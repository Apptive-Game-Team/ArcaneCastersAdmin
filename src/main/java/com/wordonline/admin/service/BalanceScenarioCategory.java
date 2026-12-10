package com.wordonline.admin.service;

import com.fasterxml.jackson.databind.JsonNode;

enum BalanceScenarioCategory {
    FRONT_LINE("근접·전열", 1, 8),
    AREA_DAMAGE("군집·범위 공격", 9, 17, 110, 112, 167, 169),
    ANTI_AIR("공중·대공", 18, 23, 104, 106, 116, 121, 125, 127, 143, 145),
    LARGE_UNITS("대형 유닛·지속 전투", 24, 35, 140, 142),
    TARGETING("목표 우선순위·파생 소환", 36, 41, 122, 124, 161, 163),
    SPECIAL_MATCHUPS("특수 상성과 대조 전투", 42, 45),
    ATTACK_BUILDINGS("공격 건물", 46, 61, 131, 133),
    AREA_DEFENSE("소환과 지역 방어", 62, 67, 113, 115, 164, 166),
    SUPPORT("회복과 방어 지원", 68, 79, 128, 130, 134, 139),
    MANA("마나 생산과 재투자", 80, 81),
    TOTEMS("낙하형 지원 토템", 82, 85),
    CHARGE("돌격과 저지", 86, 103, 107, 109, 158, 160),
    BASE_ATTACK("본체 돌파", 146, 157, 170, 175),
    RIDER_COMPARISON("폭풍기수 비교", 176, 187),
    ELIMINATION("전멸전");

    final String label;
    // Seed scenario IDs identify immutable matchups, including their placement variants.
    private final int[] seedRanges;

    BalanceScenarioCategory(String label, int... seedRanges) {
        this.label = label;
        this.seedRanges = seedRanges;
    }

    static String forScenario(JsonNode scenario) {
        if (scenario.hasNonNull("category")) return scenario.get("category").asText();
        int id = scenario.path("id").asInt();
        for (var category : values()) {
            for (int i = 0; i < category.seedRanges.length; i += 2) {
                if (id >= category.seedRanges[i] && id <= category.seedRanges[i + 1]) {
                    return category.label;
                }
            }
        }
        return scenario.path("mode").asText(ELIMINATION.label);
    }
}
