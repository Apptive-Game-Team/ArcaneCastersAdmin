const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../main/resources/static/js/balance-model.js');
test('rock blast owns damage while radius still follows the explosion', () => {
    const s = {objects: {
        rock_blast: {values: {damage: 151, medium_blast_damage: 351}},
        rock_explode: {values: {damage: 150, medium_blast_damage: 350, radius: 2}}
    }, magics: [{name: 'rock_blast', objectName: 'rock_explode', ownParameters: ['damage', 'medium_blast_damage']}]};
    assert.equal(M.value(s, 'rock_blast', 'damage').value, 151);
    assert.equal(M.value(s, 'rock_blast', 'medium_blast_damage').value, 351);
    assert.equal(M.value(s, 'rock_blast', 'radius').value, 2);
});
function snapshot() {
    return {objects: {
        swarm: {values: {quantity: 3, mana_cost: 5}, tags: []},
        unit: {values: {damage: 20, attack_interval: 2, hp: 100}, tags: []},
        bean_shooter: {values: {damage: 130, quantity: 2, mana_cost: 10, attack_interval: 2}, tags: ['unit']},
        bean: {values: {damage: 999, speed: 7}, tags: []},
        lightning_cloud: {values: {quantity: 10, attack_interval: 2}, tags: []},
        lightning_drop: {values: {damage: 50}, tags: []}
    }, references: {bean_shooter: {projectile_speed: {objectName: 'bean', parameterName: 'speed', multiplier: 1}}, lightning_cloud: {damage: {objectName: 'lightning_drop', parameterName: 'damage', multiplier: 1}}}, magics: [{name: 'swarm', kind: 'Spawn', objectName: 'unit'}, {name: 'lightning_cloud', kind: 'Drop', objectName: 'lightning_cloud'}]};
}
test('군집 소환의 개체 능력치와 소환 수 및 마나 출처를 분리한다', () => {
    const s = snapshot();
    assert.equal(M.calculate(s, 'swarm', 'individual_dps').value, 10);
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, 30);
    assert.equal(M.calculate(s, 'swarm', 'dps_per_mana').value, 6);
    assert.equal(M.calculate(s, 'swarm', 'total_hp').value, 300);
    assert.equal(M.calculate(s, 'swarm', 'hp_per_mana').value, 60);
    assert.match(M.calculate(s, 'swarm', 'total_dps').reason, /unit.damage.*swarm.quantity/);
    s.objects.unit.values.damage = 40;
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, 60);
});
test('확인된 참조만 사용하고 Bean Shooter 공격력은 자체 값을 사용한다', () => {
    const s = snapshot();
    assert.equal(M.value(s, 'bean_shooter', 'damage').value, 130);
    assert.equal(M.value(s, 'bean_shooter', 'projectile_speed').source, 'bean');
    assert.equal(M.calculate(s, 'lightning_cloud', 'individual_dps').value, 25);
    assert.equal(M.calculate(s, 'lightning_cloud', 'total_dps').value, null);
});
test('누락 수량과 0 분모 및 소수 수량을 계산 불가로 처리하고 피해 0은 유지한다', () => {
    const s = snapshot();
    delete s.objects.swarm.values.quantity;
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, null);
    assert.match(M.calculate(s, 'swarm', 'total_dps').reason, /swarm.quantity/);
    s.objects.swarm.values.quantity = 1.5;
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, null);
    s.objects.swarm.values.quantity = 3; s.objects.unit.values.damage = 0;
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, 0);
    s.objects.unit.values.attack_interval = 0;
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, null);
    s.objects.unit.values.attack_interval = 2; s.objects.swarm.values.mana_cost = 0;
    assert.equal(M.calculate(s, 'swarm', 'dps_per_mana').value, null);
});
test('태그 없이도 Spawn 유닛을 분류하고 태그는 완전 일치한다', () => {
    const dev = snapshot(), deploy = {objects: {}, magics: []};
    assert.equal(M.matches(dev, 'swarm', 'unit', []), true);
    assert.equal(M.matches(deploy, 'swarm', 'unit', []), false);
    dev.objects.swarm.tags = ['unit-elite'];
    assert.equal(M.matches(dev, 'swarm', 'unit', ['unit']), false);
    assert.equal(M.matches(dev, 'swarm', 'unit', ['unit-elite']), true);
});

test('저장된 다단계 참조와 배율을 따라 광역 반경·면적을 계산한다', () => {
    const s = snapshot();
    s.references = {swarm: {attack_area_radius: {objectName: 'unit', parameterName: 'range_alias', multiplier: 0.5}},
        unit: {range_alias: {objectName: 'bean', parameterName: 'speed', multiplier: 2}}};
    assert.equal(M.value(s, 'swarm', 'attack_area_radius').value, 7);
    assert.equal(M.calculate(s, 'swarm', 'attack_area').value, Math.PI * 49);
    assert.equal(M.value(s, 'swarm', 'attack_area_radius').source, 'bean');
    s.references = {};
    assert.equal(M.value(s, 'bean_shooter', 'projectile_speed').value, null);
    assert.equal(M.calculate(s, 'swarm', 'attack_area').value, null);
});
test('순환 참조와 존재하지 않는 원본은 N/A로 표시한다', () => {
    const s = snapshot();
    s.references = {unit: {damage: {objectName: 'swarm', parameterName: 'damage', multiplier: 1}}};
    assert.equal(M.value(s, 'swarm', 'damage').value, null);
    assert.match(M.value(s, 'swarm', 'damage').reason, /순환/);
    s.references.unit.damage.objectName = 'missing';
    assert.equal(M.calculate(s, 'swarm', 'total_dps').value, null);
    s.objects.bean.tags = ['TYPE_Unit'];
    assert.equal(M.kind(s, 'bean'), 'unit');
});
