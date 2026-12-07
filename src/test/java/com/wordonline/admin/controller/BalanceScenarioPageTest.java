package com.wordonline.admin.controller;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(BalanceScenarioController.class)
@AutoConfigureMockMvc(addFilters = false)
class BalanceScenarioPageTest {
    @Autowired MockMvc mvc;
    @MockitoBean com.wordonline.admin.service.BalanceLabService lab;
    @MockitoBean JwtDecoder jwtDecoder;

    @Test
    void rendersTheAdminNavigationThemeAndManaComparison() throws Exception {
        var html = mvc.perform(get("/admin/balance-scenarios"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("id=\"adminNavMenu\"")))
                .andExpect(content().string(containsString("href=\"/css/theevilent-theme.css\"")))
                .andExpect(content().string(containsString("id=\"mana-gap\"")))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        // The local browser preview uses the HTML produced by Thymeleaf.
        var preview = Path.of("build", "reports", "preview", "balance-scenarios.html");
        Files.createDirectories(preview.getParent());
        Files.writeString(preview, html);
    }
}
