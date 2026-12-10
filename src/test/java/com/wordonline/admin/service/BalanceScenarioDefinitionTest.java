package com.wordonline.admin.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.*;

class BalanceScenarioDefinitionTest {
    private final Set<String> cards = Set.of("storm_rider");
    private ObjectNode definition() throws Exception {
        return (ObjectNode)new ObjectMapper().readTree("""
            {"id":188,"title":"기수 돌파","teams":[[{"card":"storm_rider","x":5,"z":5}],[]]}
            """);
    }
    @Test void fillsDefaultsWithoutLabelingTheMatch() throws Exception {
        var result=BalanceScenarioDefinition.validate(definition(), cards);
        assertEquals("우열 미정",result.get("expected").asText());
        assertEquals("추가 대진",result.get("group").asText());
        assertTrue(result.at("/teams/0/0/at").isInt());
        assertFalse(result.has("goal"));
    }
    @Test void rejectsInvalidPlacementUnknownCardsAndReservedIds() throws Exception {
        var doc=definition();
        ((ObjectNode)doc.at("/teams/0/0")).put("at",120);
        assertThrows(ResponseStatusException.class,()->BalanceScenarioDefinition.validate(doc,cards));
        var unknown=definition();
        assertThrows(ResponseStatusException.class,()->BalanceScenarioDefinition.validate(unknown,Set.of()));
        var reserved=definition().put("id",9);
        assertThrows(ResponseStatusException.class,()->BalanceScenarioDefinition.validate(reserved,cards));
    }
}
