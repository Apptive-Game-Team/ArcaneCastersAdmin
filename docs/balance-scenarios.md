# 밸런스 시나리오
관리자 화면에서 대진을 선택하면 두 DB 버전을 같은 엔진, 시드, 배치로 재생한다. 왼쪽·오른쪽은 원본 편성 기준이다. 각 버전은 시드 1, 2, 3, 7, 11과 좌우 반전을 조합해 10판을 실행한다.

관리자가 지정한 목표는 개발 DB의 balance_lab_scenarios에 저장된다. 미지정과 우열 미정은 밸런스 채점에서 제외한다. 직군과 마나만으로 작성한 기존 예측은 참고용이다. 두 관리자가 동시에 같은 대진을 수정하면 먼저 저장한 값이 유지된다.

DB 버전별 그래프는 서버에서 같은 WebAssembly 엔진으로 계산한 결과를 사용한다. Node.js 22가 필요하다. 각 판에는 원본 기준 승자, 종료 시각, 추가 구매 횟수, 폭풍기수의 첫 본체 타격 시각·타격 수·피해를 기록한다. 재생용 위치 프레임은 선택한 버전에서 다시 계산한다. 과거 서버 바이너리의 플레이 기록과는 구분한다.

새 대진은 아래 CLI로 등록할 수 있다. 배치나 판정 규칙을 바꿀 때는 새 시나리오 ID 또는 새 엔진 ID를 부여해 기존 결과를 보존한다. 기존 실험 JSON은 회귀 테스트 전용이다.

밸런스 PR을 준비할 때는 DB 저장소의 scripts/manual/balance_label_report.sql을 실행한다. 목표가 지정된 모든 대진을 확인하고 미실행 결과는 미검증으로 남긴다. 폭풍기수의 역할은 본체 공격 기록으로 함께 검토한다.

전체 라벨을 실행하려면 BALANCE_ADMIN_JWT 환경 변수에 관리자 세션 토큰을 제공하고 `node tools/balance-runner/labeled-runs.mjs <관리자 origin> <DB 버전>`을 실행한다. 각 줄에 대진 ID, 목표, 라벨 revision, 일치 횟수가 JSON으로 출력된다. 토큰은 출력하지 않는다.

## 새 대진 등록

관리자 저장소 루트에서 실행한다. 기본 주소는 로컬 미리보기다. 공유 환경에서는 BALANCE_ADMIN_URL과 BALANCE_ADMIN_JWT를 설정한다.

```sh
node tools/balance-runner/scenario.mjs init rider.json
node tools/balance-runner/scenario.mjs cards 폭풍
# rider.json의 teams[0]과 teams[1]에 왼쪽과 오른쪽의 카드, x, z, 소환 시각(초)을 입력한다.
node tools/balance-runner/scenario.mjs check rider.json
node tools/balance-runner/scenario.mjs register rider.json
```

새 대진은 JSON의 `category`에 화면에 표시되는 전투 주제(예: `공중·대공`, `군집·범위 공격`)를 지정할 수 있다. 생략하면 전투 방식인 전멸전 또는 본체 돌파로 분류한다. 등록 후 ‘전체’ 또는 해당 분류에서 ID를 검색한다. 같은 ID와 편성을 다시 등록해도 목표와 기록은 유지된다. 편성을 바꿨다면 새 ID로 등록한다. 목표는 기본으로 미지정이다. 개발자가 목표를 정한 뒤에만 `node tools/balance-runner/scenario.mjs goal <ID> left`처럼 저장한다. 화면에서 지정해도 같다.
처음 열면 A는 직전 DB 버전, B는 최신 DB 버전이다. 버전이 하나면 양쪽에 같은 버전을 표시한다. 그래프는 최근 5개 버전의 결과를 조회한다. 이전·다음 버튼으로 다섯 개씩 넘겨도 비교 버전은 유지된다. 버전 선택 목록에서도 과거 목록을 열 수 있다.
