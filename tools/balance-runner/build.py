"""Build the admin WebAssembly asset from a clean archive of the pinned private engine."""
import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

ENGINE = "977a13bdb33f4af79606c422ede73e9a9cbe5fdc"
here = Path(__file__).resolve().parent
checkout, destination = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    archive = subprocess.check_output(["git", "-C", str(checkout), "archive", ENGINE])
    with tarfile.open(fileobj=io.BytesIO(archive)) as source:
        source.extractall(work, filter="data")
    sim = work / "crates/sim"
    (sim / "examples").mkdir(exist_ok=True)
    shutil.copyfile(here / "runner.rs", sim / "examples/scenario.rs")
    with (sim / "Cargo.toml").open("a") as cargo:
        cargo.write('\n[[example]]\nname="scenario"\ncrate-type=["cdylib"]\n')
    # Observe effective damage after the normal engine calculation, without changing combat.
    path = sim / "src/game/domain/object/component/mob/simple/player_health_component.rs"
    old = "mob::apply_damage(&self.mob, attack_info);"
    hook = """let hp = self.mob.hp().max(0);
        let source = attack_info.attacker_id;
        mob::apply_damage(&self.mob, attack_info);
        let damage = hp - self.mob.hp().max(0);
        if damage > 0 {
            #[link(wasm_import_module = "env")]
unsafe extern "C" { fn base_hit(source:i32, tick:i32, damage:i32); }
            unsafe { base_hit(source,self.game_context().get_frame_num()+1,damage); }
        }"""
    src = path.read_text()
    assert src.count(old) == 1
    path.write_text(src.replace(old, hook))
    target = Path(os.environ.get("CARGO_TARGET_DIR", work / "target")).resolve()
    env = dict(os.environ, CARGO_TARGET_DIR=str(target), CARGO_PROFILE_RELEASE_LTO="false")
    subprocess.run(["cargo","build","--locked","--release","--example","scenario","--target","wasm32-unknown-unknown"],cwd=work,env=env,check=True)
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(target / "wasm32-unknown-unknown/release/examples/scenario.wasm", destination)
