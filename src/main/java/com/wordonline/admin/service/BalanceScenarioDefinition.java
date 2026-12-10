package com.wordonline.admin.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Set;

/** A new ID preserves the meaning of every previously recorded fight. */
final class BalanceScenarioDefinition {
    static void require(boolean ok, String message) {
        if (!ok) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    static ObjectNode validate(JsonNode input, Set<String> cards) {
        require(input instanceof ObjectNode, "시나리오 JSON 객체가 필요합니다.");
        var doc = ((ObjectNode) input).deepCopy();
        doc.fieldNames().forEachRemaining(k -> require(Set.of("id","title","why","mode","group","category","expected","note","teams").contains(k), "지원하지 않는 필드: " + k));
        require(doc.path("id").isIntegralNumber() && doc.get("id").canConvertToInt() && doc.get("id").asInt() > 187,
                "새 대진 ID는 188 이상의 정수여야 합니다.");
        text(doc,"title",120);
        if (doc.has("note")) text(doc,"note",1000);
        if (!doc.has("why")) doc.put("why","");
        require(doc.get("why").isTextual() && doc.get("why").textValue().length() <= 1000, "예측 근거를 확인하세요.");
        defaults(doc,"expected","우열 미정",Set.of("왼쪽","오른쪽","우열 미정"));
        defaults(doc,"mode","전멸전",Set.of("전멸전","본체 돌파"));
        defaults(doc,"group","추가 대진",Set.of("추가 대진","기존 대진"));
        if (doc.has("category")) {
            require(java.util.Arrays.stream(BalanceScenarioCategory.values())
                    .anyMatch(c -> c.label.equals(doc.path("category").asText())), "지원하지 않는 대진 분류입니다.");
        }
        var teams=doc.path("teams");
        require(teams.isArray() && teams.size()==2,"teams에 왼쪽·오른쪽 편성을 차례로 넣으세요.");
        int count=0;
        for (var team : teams) {
            require(team.isArray() && team.size()<=32,"한쪽에 최대 32회 소환을 지정할 수 있습니다.");
            count+=team.size();
            for (var unit : team) {
                require(unit.isObject(),"소환 정보가 필요합니다.");
                unit.fieldNames().forEachRemaining(k -> require(Set.of("card","x","z","at").contains(k),"지원하지 않는 소환 필드: "+k));
                require(cards.contains(unit.path("card").asText("")),"등록되지 않은 카드: "+unit.path("card").asText(""));
                number(unit,"x",16); number(unit,"z",10);
                if (!unit.has("at")) ((ObjectNode)unit).put("at",0);
                number(unit,"at",119.95);
            }
        }
        require(count>0,"하나 이상의 소환을 지정하세요.");
        return doc;
    }

    private static void defaults(ObjectNode doc,String key,String fallback,Set<String> allowed) {
        if (!doc.has(key)) doc.put(key,fallback);
        require(allowed.contains(doc.get(key).asText("")),"지원하지 않는 "+key+" 값입니다.");
    }
    private static void text(JsonNode doc,String key,int size) {
        var v=doc.path(key);
        require(v.isTextual() && !v.textValue().isBlank() && v.textValue().length()<=size,key+" 길이를 확인하세요.");
    }
    private static void number(JsonNode doc,String key,double max) {
        var v=doc.path(key);
        require(v.isNumber() && v.asDouble()>=0 && v.asDouble()<=max,key+" 범위는 0~"+max+"입니다.");
    }
}
