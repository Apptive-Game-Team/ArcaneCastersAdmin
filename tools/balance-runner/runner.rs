use ac_sim::game::{
    domain::{
        game_session_data::GameSessionData,
        magic::magic_registry::MagicRegistry,
        object::{
            component::mob::mob::Mob,
            game_object::{GameObject, GameObjectRef},
            prefab::{prefab_provider::PrefabProvider, prefab_type::PrefabType as P},
            vector3::Vector3 as V,
        },
        parameters::{MapParameterSource, Parameters},
        player_data::PlayerData,
    },
    dto::Master,
    service::{
        game_context::{GameContext, GameContextHooks},
        game_timer::{Clock, GameTimer},
        mana_charger::ManaCharger,
        objects_info_dto_builder::ObjectsInfoDtoBuilder,
        result_checker::{ResultChecker, ResultCheckerBase},
        system::{
            game_object_add_remote_system::GameObjectAddRemoteSystem as Flush,
            game_object_state_initial_system::GameObjectStateInitialSystem as Init,
            game_system::GameSystem, physic_system::PhysicSystem,
        },
    },
    util::random::JavaRandom,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{collections::BTreeMap, rc::Rc, sync::Arc};
#[derive(Deserialize)]
struct Row {
    id: u32,
    base: bool,
    teams: [Vec<(String, f32, f32, u32)>; 2],
}
#[derive(Deserialize)]
struct Input {
    row: Row,
    seed: i64,
    mirror: bool,
    values: BTreeMap<String, f64>,
}
use ac_sim::game::{domain::magic::magic::BoundMagic, service::magic_input_handler::MagicLookup};
struct NoMagic;
impl MagicLookup for NoMagic {
    fn parse_magic(
        &self,
        _: i64,
        _: i64,
        _: &std::collections::HashSet<i64>,
    ) -> Option<Arc<BoundMagic>> {
        None
    }
    fn get_magic(&self, _: i64) -> Option<Arc<BoundMagic>> {
        None
    }
}
struct Hooks;
impl GameContextHooks for Hooks {
    fn on_object_initialization_failed(&self, _: &GameObjectRef, e: &str) {
        panic!("prefab: {e}")
    }
}
struct ScenarioEnd;
impl ResultChecker for ScenarioEnd {
    fn as_any(&self) -> &dyn std::any::Any {
        self
    }
    fn base(&self) -> &ResultCheckerBase {
        unreachable!("no network session in the scenario runner")
    }
    // The runner scores base HP after both sides have finished the tick.
    fn set_loser(&self, _: Master) {}
}
const SIDES: [Master; 2] = [Master::LeftPlayer, Master::RightPlayer];
fn point(x: f32, z: f32, m: bool) -> V {
    V::new(if m { 16. - x } else { x }, 0., z)
}
fn run(r: &Row, m: bool, seed: i64, params: Parameters, infantry_cost: i32) -> Value {
    let clock = Rc::new(TickClock::default());
    let charger = ManaCharger::new(&params);
    let mut l = PlayerData::new(charger.clone());
    let mut h = PlayerData::new(charger);
    l.mana = 0;
    h.mana = 0;
    let c = GameContext::with_hooks(
        params,
        GameSessionData::new(l, h),
        GameTimer::with_durations(180000, 60000, clock.clone()),
        Arc::new(PrefabProvider::standard()),
        Rc::new(Hooks),
        Box::new(JavaRandom::new(seed)),
    );
    c.set_magic_parser(Arc::new(NoMagic));
    c.set_result_checker(Rc::new(ScenarioEnd));
    c.set_objects_info_dto_builder(Rc::new(ObjectsInfoDtoBuilder::new()));
    c.set_delta_time(0.05);
    let reg = MagicRegistry::standard();
    let base = r.base;
    let econ = matches!(r.id, 80 | 81);
    let mut bought = [0; 2];
    let mut minions = vec![];
    GameObject::new(Master::None, P::Wall, V::ZERO, &c);
    for i in 0..2 {
        if base {
            GameObject::new(
                SIDES[i],
                P::Player,
                point(if i == 0 { 1. } else { 15. }, 5., false),
                &c,
            );
        }
    }
    if r.id == 40 {
        GameObject::new(
            SIDES[m as usize],
            P::MediumRockRemnant,
            point(7., 5., m),
            &c,
        );
    }
    Flush.update(&c);
    let spawn = |name: &str, team: usize, x: f32, z: f32, slot: usize| {
        let side = SIDES[team ^ (m as usize)];
        let old = c.get_game_session_data().game_objects_to_add_len();
        reg.get_bean(name)
            .unwrap_or_else(|| panic!("missing magic {name}"))
            .run_with_origin(
                &c,
                side,
                Some(point(if team == 0 { 1. } else { 15. }, 5., m)),
                point(x, z, m),
            );
        let all = c.get_game_session_data().game_objects_to_add_snapshot();
        let group = &all[old..];
        if name == "earth_call" && r.id == 40 {
            assert!(
                group.iter().any(|o| o.get_type() == P::RockGolem),
                "medium remnant was not converted"
            );
        }
        let back = if team == 0 { -0.8 } else { 0.8 };
        if name == "storm_rider" {
            for o in group {
                unsafe { rider_spawn(o.get_id(), team as i32, slot as i32) };
            }
        }
        let offsets: &[(f32, f32)] = match group.len() {
            2 => &[(0., -0.5), (0., 0.5)],
            3 => &[(0., -0.5), (0., 0.5), (back, 0.)],
            5 => &[(0., 0.), (-0.6, -0.6), (-0.6, 0.6), (0.6, -0.6), (0.6, 0.6)],
            _ => &[],
        };
        if !matches!(name, "earth_call" | "will_o_wisp") {
            for (o, (dx, dz)) in group.iter().zip(offsets) {
                let mut v = point(x + dx, z + dz, m);
                v.y = o.get_position().y;
                o.set_position(v);
            }
        }
    };
    if r.id == 40 {
        Init.update(&c);
        PhysicSystem::default().update(&c);
        Flush.update(&c);
    }
    let mut first = None;
    let mut base_damage = 0;
    let mut max_hp = 0;
    let mut end = "timeout";
    let mut last = None;
    let mut since = 0;
    let mut time = 2400;
    let mut alive = [0; 2];
    let mut hp = [0; 2];
    let mut well_end = None;
    let mut tower_at_wave = None;
    let mut frames = Vec::new();
    let capture = seed == 1 && !m;
    for tick in 0..2400 {
        clock.0.set(tick as i64 * 50);
        if tick == 420 && matches!(r.id, 74 | 75) {
            tower_at_wave = Some(
                c.get_active_game_objects()
                    .iter()
                    .any(|o| o.get_type() == P::ElectricTower),
            );
        }
        for physical in 0..2 {
            let i = physical ^ (m as usize);
            for (slot, (name, x, z, at_tick)) in r.teams[i].iter().enumerate() {
                let at = *at_tick;
                if tick == at {
                    spawn(name, i, *x, *z, slot);
                }
            }
        }
        if tick == 400 && r.id == 80 {
            for (i, x) in minions.drain(..) {
                spawn("arcane_infantry", i, x, 5., 0);
            }
        }
        Flush.update(&c);
        Init.update(&c);
        for o in c.get_active_game_objects() {
            o.update();
        }
        PhysicSystem::default().update(&c);
        Flush.update(&c);
        for o in c.get_active_game_objects() {
            o.apply_update();
        }
        c.increment_frame_num();
        let objs = c.get_active_game_objects();
        alive = [0; 2];
        hp = [0; 2];
        for o in &objs {
            if let Some(i) = SIDES.iter().position(|s| *s == o.get_master()) {
                if let Some(v) = o.get_component::<dyn Mob>() {
                    if o.get_type() != P::Player && v.get_hp() > 0 {
                        alive[i] += 1;
                        hp[i] += v.get_hp();
                    }
                }
            }
        }
        if capture && (tick % 4 == 0 || (base && hp.contains(&0)) || tick == 2399) {
            let units = objs
                .iter()
                .filter_map(|o| {
                    let side = SIDES.iter().position(|s| *s == o.get_master())?;
                    let pos = o.get_position();
                    let mob = o.get_component::<dyn Mob>();
                    let (hp, max) = mob.map_or((0, 0), |v| (v.get_hp(), v.get_max_hp()));
                    Some(json!([
                        o.get_id(),
                        o.get_type().name(),
                        side,
                        pos.x,
                        pos.z,
                        hp,
                        max
                    ]))
                })
                .collect::<Vec<_>>();
            frames.push(json!([tick + 1, units]));
        }
        if econ {
            if well_end.is_none() && !objs.iter().any(|o| o.get_type() == P::ManaWell) {
                well_end = Some(tick + 1);
            }
            if tick < 400 {
                for i in 0..2 {
                    let data = c.get_game_session_data();
                    let mut pl = data
                        .get_player_data(SIDES[i ^ (m as usize)])
                        .unwrap()
                        .borrow_mut();
                    let mut ch = pl.mana_charger.clone();
                    ch.charge_mana(&mut pl, 0.05);
                    pl.mana_charger = ch;
                    if (r.id == 80 || alive[i ^ (m as usize)] > 0) && pl.spend_mana(infantry_cost) {
                        drop(pl);
                        bought[i] += 1;
                        let x = if i == 0 { 3. } else { 13. };
                        if r.id == 80 {
                            minions.push((i, x));
                        } else {
                            spawn("arcane_infantry", i, x, 5., 0);
                            alive[i ^ (m as usize)] += 1;
                        }
                    }
                }
            }
        }
        if !base && r.id >= 158 && tick < 80 {
            continue;
        }
        if (matches!(r.id, 74 | 75) && tick < 420) || (r.id == 80 && tick < 400) {
            continue;
        }
        if base {
            let data = c.get_game_session_data();
            let enemy = if m {
                data.left_player_data.borrow().hp
            } else {
                data.right_player_data.borrow().hp
            };
            max_hp = max_hp.max(enemy);
            base_damage = max_hp - enemy;
            if base_damage > 0 && first.is_none() {
                first = Some(tick + 1);
            }
        }
        let dead = if base {
            let data = c.get_game_session_data();
            let a = data.left_player_data.borrow().hp;
            let b = data.right_player_data.borrow().hp;
            [a <= 0, b <= 0]
        } else {
            [alive[0] == 0, alive[1] == 0]
        };
        let state = match dead {
            [true, true] => Some("draw"),
            [true, false] => Some("right"),
            [false, true] => Some("left"),
            _ => None,
        };
        if last != state {
            since = tick;
            last = state;
        }
        if let Some(result) = state {
            if base || tick - since >= 60 {
                end = result;
                time = tick + 1;
                break;
            }
        }
    }
    json!({"id":r.id,"mirrored":m,"frames":frames,"winner":end,"firstBaseDamageTick":first,"baseDamage":base_damage,"seconds":time as f64/20.,"alive":alive,"hp":hp,"purchasesOriginalTeams":bought,"wellRemovedTick":well_end,"towerAtWave":tower_at_wave})
}

#[derive(Default)]
struct TickClock(std::cell::Cell<i64>);
impl Clock for TickClock {
    fn current_time_millis(&self) -> i64 {
        self.0.get()
    }
}
#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn rider_spawn(id: i32, side: i32, slot: i32);
}
thread_local! {
    static INPUT: std::cell::RefCell<Vec<u8>> = Default::default();
    static OUTPUT: std::cell::RefCell<Vec<u8>> = Default::default();
}
#[unsafe(no_mangle)]
pub extern "C" fn input_ptr(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|v| {
        v.resize(len, 0);
        v.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn simulate() -> *const u8 {
    let i: Input = INPUT.with_borrow(|v| serde_json::from_slice(v).expect("scenario input"));
    let mut p = MapParameterSource::new();
    let infantry_cost = i.values["arcane_infantry.mana_cost"] as i32;
    for (k, v) in i.values {
        let (obj, param) = k.split_once('.').unwrap();
        p.insert(obj, param, v);
    }
    let result = run(&i.row, i.mirror, i.seed, Parameters::new(Arc::new(p)), infantry_cost);
    OUTPUT.with_borrow_mut(|v| {
        *v = serde_json::to_vec(&result).unwrap();
        v.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> usize {
    OUTPUT.with_borrow(|v| v.len())
}
