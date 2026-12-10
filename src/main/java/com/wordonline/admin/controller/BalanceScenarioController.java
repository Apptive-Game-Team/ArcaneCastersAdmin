package com.wordonline.admin.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.wordonline.admin.service.BalanceLabService;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;
import java.security.Principal;
import java.util.*;

@Controller
@PreAuthorize("hasAuthority('WORDONLINE_ADMIN')")
public class BalanceScenarioController {
    private final BalanceLabService lab;
    public BalanceScenarioController(BalanceLabService lab){this.lab=lab;}

    @GetMapping("/admin/balance-scenarios")
    public String scenarios(){return "admin-balance-scenarios";}

    @ResponseBody @GetMapping("/admin/balance-scenarios/catalog")
    public Map<String,Object> catalog(){return lab.catalog();}

    @ResponseBody @PostMapping("/admin/balance-scenarios/register")
    public Map<String,Object> register(@RequestBody JsonNode definition,@RequestParam(defaultValue="false") boolean check) {
        return lab.register(definition,check);
    }

    @ExceptionHandler(org.springframework.web.server.ResponseStatusException.class)
    @ResponseBody
    public org.springframework.http.ResponseEntity<Map<String,String>> problem(org.springframework.web.server.ResponseStatusException error) {
        return org.springframework.http.ResponseEntity.status(error.getStatusCode())
            .body(Map.of("error",Objects.toString(error.getReason(),error.getStatusCode().toString())));
    }
    @ResponseBody @PutMapping("/admin/balance-scenarios/{id}/goal")
    public Map<String,Object> goal(@PathVariable int id,@RequestBody BalanceLabService.Label input,Principal principal){
        return lab.label(id,input,principal.getName());
    }

    @ResponseBody @GetMapping("/admin/balance-scenarios/versions")
    public List<Map<String,Object>> versions(){return lab.versions();}

    @ResponseBody @GetMapping("/admin/balance-scenarios/versions/{version}")
    public JsonNode parameters(@PathVariable String version){return lab.parameters(version);}

    @ResponseBody @GetMapping("/admin/balance-scenarios/{id}/history")
    public List<Map<String,Object>> history(@PathVariable int id,@RequestParam(required=false) String through){return lab.history(id,through);}

    @ResponseBody @GetMapping("/admin/balance-scenarios/{id}/fights/{version}")
    public List<JsonNode> fights(@PathVariable int id,@PathVariable String version){return lab.fights(id,version);}

    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    @PostMapping("/admin/balance-scenarios/{id}/fights/{version}")
    public void record(@PathVariable int id,@PathVariable String version){lab.record(id,version);}

    @ResponseBody @GetMapping(value="/admin/balance-scenarios/engine",produces="application/wasm")
    public Resource engine(){return new ClassPathResource("balance/scenario.wasm");}
}
