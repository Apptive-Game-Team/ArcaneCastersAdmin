package com.wordonline.admin.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
public class BalanceLabService {
    public static final String ENGINE = "977a13b-wasm-2";
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    public BalanceLabService(@Qualifier("jdbcTemplate") JdbcTemplate primary,
                             @Qualifier("secondaryJdbcTemplate") Optional<JdbcTemplate> dev, ObjectMapper mapper) {
        this.db=dev.orElse(primary);
        this.mapper=mapper;
    }
    private JsonNode json(String value) {
        try {return mapper.readTree(value);} catch(java.io.IOException e){throw new IllegalStateException(e);}
    }
    public Map<String,Object> catalog() {
        var cards=new TreeMap<String,Object>();
        db.query("SELECT name,display_name FROM balance_lab_cards", rs->{cards.put(rs.getString(1),Map.of("name",rs.getString(2)));});
        var rows=db.query("SELECT definition::text,goal,revision FROM balance_lab_scenarios ORDER BY id",
            (rs,i)->{var q=(com.fasterxml.jackson.databind.node.ObjectNode)json(rs.getString(1));
                q.put("category", BalanceScenarioCategory.forScenario(q));
                q.put("goal",rs.getString(2));q.put("revision",rs.getLong(3));return q;});
        return Map.of("cards",cards,"scenarios",rows);
    }
    public Map<String,Object> register(JsonNode input, boolean check) {
        var cards = Set.copyOf(db.queryForList("SELECT name FROM balance_lab_cards", String.class));
        var doc = BalanceScenarioDefinition.validate(input, cards);
        int id = doc.get("id").intValue();
        if (!check && db.update("INSERT INTO balance_lab_scenarios(id,definition) VALUES (?,?::jsonb) ON CONFLICT (id) DO NOTHING",
                id, doc.toString()) == 1) return Map.of("id",id,"status","created");
        var matches = db.queryForList("SELECT definition=?::jsonb FROM balance_lab_scenarios WHERE id=?",
                Boolean.class,doc.toString(),id);
        if (!matches.isEmpty() && !matches.getFirst())
            throw new ResponseStatusException(HttpStatus.CONFLICT,"같은 ID에 다른 대진이 있습니다. 새 ID를 사용하세요.");
        return Map.of("id",id,"status",matches.isEmpty()?"available":"existing");
    }
    public record Label(String goal,Long revision){}
    public Map<String,Object> label(int id,Label input,String user){
        if(input==null||input.revision()==null||input.revision()<0||
            (input.goal()!=null&&!Set.of("left","right","draw","undecided").contains(input.goal())))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int count=db.update("UPDATE balance_lab_scenarios SET goal=?,revision=revision+1,labeled_by=?,labeled_at=now() WHERE id=? AND revision=?",
            input.goal(),user,id,input.revision());
        if(count!=1)throw new ResponseStatusException(HttpStatus.CONFLICT,"다른 관리자의 변경을 확인한 뒤 다시 저장하세요.");
        return Map.of("revision",input.revision()+1);
    }
    public List<Map<String,Object>> versions(){
        return db.queryForList("SELECT version,source FROM balance_lab_versions ORDER BY ordinal");
    }
    public JsonNode parameters(String version){
        var values=db.query("SELECT parameters::text FROM balance_lab_versions WHERE version=?",(rs,i)->json(rs.getString(1)),version);
        if(values.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return values.get(0);
    }
    public List<Map<String,Object>> history(int id,String through){
        return db.queryForList("""
            SELECT v.version, r.result->>'winner' winner, count(r.seed) games
            FROM (SELECT version,ordinal FROM balance_lab_versions
                  WHERE CAST(? AS text) IS NULL OR ordinal <= (SELECT ordinal FROM balance_lab_versions WHERE version=?)
                  ORDER BY ordinal DESC LIMIT 5) v LEFT JOIN balance_lab_results r
              ON r.version=v.version AND r.scenario_id=? AND r.engine=?
            GROUP BY v.ordinal,v.version,r.result->>'winner' ORDER BY v.ordinal
            """, through,through,id,ENGINE);
    }
    public List<JsonNode> fights(int id,String version){
        return db.query("SELECT jsonb_build_object('seed',seed,'mirror',mirrored,'result',result)::text FROM balance_lab_results WHERE scenario_id=? AND version=? AND engine=? ORDER BY seed,mirrored",
            (rs,i)->json(rs.getString(1)),id,version,ENGINE);
    }
    private final java.util.concurrent.Semaphore slots=new java.util.concurrent.Semaphore(2);
    public void record(int id,String version) {
        Integer n=db.queryForObject("SELECT count(*) FROM balance_lab_results WHERE scenario_id=? AND version=? AND engine=?",Integer.class,id,version,ENGINE);
        if(n!=null&&n==10)return;
        if(!slots.tryAcquire())throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"다른 기록을 계산 중입니다.");
        java.nio.file.Path dir=null;
        Process process=null;
        try {
            var rows=db.query("SELECT definition::text FROM balance_lab_scenarios WHERE id=?",(rs,i)->json(rs.getString(1)),id);
            if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            var payload=Map.of("scenario",rows.get(0),"values",parameters(version));
            dir=java.nio.file.Files.createTempDirectory("balance-lab-");
            var input=dir.resolve("input.json");var wasm=dir.resolve("engine.wasm");var output=dir.resolve("output.json");
            mapper.writeValue(input.toFile(),payload);
            try(var stream=new org.springframework.core.io.ClassPathResource("balance/scenario.wasm").getInputStream()){java.nio.file.Files.copy(stream,wasm);}
            var js=dir.resolve("record.cjs");
            java.nio.file.Files.writeString(js,"const self={};\n"+resource("static/js/balance-worker.js")+"\n"+resource("balance/record.cjs"));
            process=new ProcessBuilder("node",js.toString(),input.toString(),wasm.toString(),output.toString())
                .redirectError(ProcessBuilder.Redirect.DISCARD).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
            if(!process.waitFor(45,java.util.concurrent.TimeUnit.SECONDS)||process.exitValue()!=0)
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"전투 기록을 생성하지 못했습니다.");
            var runs=mapper.readTree(output.toFile());
            if(runs.size()!=10)throw new IllegalStateException("Incomplete trial set");
            // One INSERT keeps all ten trials atomic even when two admins open the same case.
            db.update("""
                INSERT INTO balance_lab_results(version,scenario_id,engine,seed,mirrored,result)
                SELECT ?,?,?,(r->>'seed')::smallint,(r->>'mirror')::boolean,r->'result'
                FROM jsonb_array_elements(?::jsonb) r ON CONFLICT DO NOTHING
                """,version,id,ENGINE,runs.toString());
        } catch(java.io.IOException e){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"실행기를 사용할 수 없습니다.",e);}
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);}
        finally {
            if(process!=null&&process.isAlive())process.destroyForcibly();
            if(dir!=null)try{
                try(var files=java.nio.file.Files.list(dir)){
                for(var f:files.toList())java.nio.file.Files.deleteIfExists(f);}
                java.nio.file.Files.deleteIfExists(dir);
            }catch(java.io.IOException ignored){}
            slots.release();
        }
    }
    private String resource(String path) throws java.io.IOException {
        return new org.springframework.core.io.ClassPathResource(path).getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
    }

}
