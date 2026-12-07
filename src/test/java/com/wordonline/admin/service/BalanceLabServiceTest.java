package com.wordonline.admin.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BalanceLabServiceTest {
    @Test void staleLabelsCannotOverwriteAnotherAdmin() {
        var primary=mock(JdbcTemplate.class);
        var dev=mock(JdbcTemplate.class);
        var lab=new BalanceLabService(primary, Optional.of(dev),new ObjectMapper());
        var ex=assertThrows(ResponseStatusException.class,()->lab.label(9,new BalanceLabService.Label("left",0L),"editor"));
        assertEquals(409,ex.getStatusCode().value());
        verifyNoInteractions(primary);
    }
    @Test void rejectsAnInvalidLabelBeforeWriting() {
        var db=mock(JdbcTemplate.class);
        var lab=new BalanceLabService(db,Optional.empty(),new ObjectMapper());
        var ex=assertThrows(ResponseStatusException.class,()->lab.label(9,new BalanceLabService.Label("timeout",0L),"editor"));
        assertEquals(400,ex.getStatusCode().value());
        verifyNoInteractions(db);
    }
}
