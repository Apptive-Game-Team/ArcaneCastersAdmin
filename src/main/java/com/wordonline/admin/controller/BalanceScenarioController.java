package com.wordonline.admin.controller;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

@Controller
@PreAuthorize("hasAuthority('WORDONLINE_ADMIN')")
public class BalanceScenarioController {
    @GetMapping("/admin/balance-scenarios")
    public String scenarios() {
        return "admin-balance-scenarios";
    }

    @ResponseBody
    @GetMapping(value = "/admin/balance-scenarios/catalog", produces = "application/json")
    public Resource catalog() {
        return new ClassPathResource("balance/scenarios.json");
    }
}
