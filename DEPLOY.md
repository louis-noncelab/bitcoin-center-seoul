# 수동 배포 안내

배포 대상은 새 `web/` 서비스입니다. 현재는 로컬 검토본이며, 실제 서버 전환은 검토한 릴리스에 대한 별도 승인 후 진행합니다. 이 문서는 배포를 실행하지 않습니다.

## 기준 문서와 설정

- [운영 절차](docs/security/operations.md): 데이터 경로, 권한, 비밀번호 검증값, 프록시, 백업과 복구의 기준입니다.
- [로컬 검증](web/README.md): 실행 방법과 검사 명령입니다.
- [PM2 템플릿](web/deploy/ecosystem.config.cjs), [nginx 템플릿](web/deploy/nginx.conf.example): 호스트명, 인증서, Node 실행 경로, 데이터 경로를 실제 서버에 맞춰 검토해야 합니다.

## 디스크와 릴리스 보존

2026-11-27 운영 서버의 루트 디스크(15GB)가 정리하지 않은 릴리스 33개(5.2GB) 때문에 가득 찼습니다. PostgreSQL이 새 연결을 열지 못했고, 웹은 로그를 쓰지 못해 종료된 뒤 재시작 한도에 걸려 11/30부터 약 3일간 502를 냈습니다. 10/19 스테이징 로그에 이미 97%가 찍혀 있었지만 알림이 없었습니다. 그래서 아래 설정을 운영 서버의 기준으로 둡니다.

- [host-guard.sh](web/deploy/host-guard.sh)를 `/usr/local/sbin/bcs-host-guard`로 설치해 매시간 실행합니다. `current`, systemd unit이 가리키는 릴리스, 그 밖의 최신 릴리스 2개만 남기고, 루트 사용량이 80% 이상이거나 공개 페이지가 200을 반환하지 않으면 `/etc/bitcoin-center-seoul/alert-webhook.url`(root 전용, URL 한 줄)의 웹훅으로 알립니다. 파일이 없으면 syslog에만 남깁니다.
- 웹 unit은 재시작 한도 없이 최대 60초 간격으로 재시작을 계속해, 원인이 해소되면 스스로 복구됩니다. journald는 200MB로 제한합니다.
- 스테이징 전에 `df -h /`를 확인하고, 사용량이 80% 이상이면 공간부터 확보합니다.

```bash
sudo install -m 755 web/deploy/host-guard.sh /usr/local/sbin/bcs-host-guard
printf 'MAILTO=""\n17 * * * * root /usr/local/sbin/bcs-host-guard >/dev/null 2>&1\n' | sudo tee /etc/cron.d/bcs-host-guard
printf '[Unit]\nStartLimitIntervalSec=0\n\n[Service]\nRestartSteps=5\nRestartMaxDelaySec=60\n' | sudo tee /etc/systemd/system/bitcoin-center-seoul-web.service.d/restart.conf
sudo install -d /etc/systemd/journald.conf.d && printf '[Journal]\nSystemMaxUse=200M\n' | sudo tee /etc/systemd/journald.conf.d/bcs.conf
sudo systemctl daemon-reload && sudo systemctl restart systemd-journald
```

## 웹 재시작과 메모리 경보

웹은 서울 시간 매일 04:00에 재시작합니다. 단일 웹 프로세스가 교체되는 몇 초 동안 요청이 끊길 수 있습니다. 타이머는 실행 중인 웹만 대상으로 하며 점검 중 놓친 실행은 건너뜁니다. 결제와 메일 워커는 각자의 서비스에서 계속 실행됩니다.

메모리 점검은 5분마다 웹 서비스의 메모리 사용량을 systemd 한도와 비교합니다. 기본 경보는 85%로, 512 MiB 한도에서는 약 435 MiB입니다. 한도를 읽지 못한 경우도 경보를 남깁니다. 웹훅이 설정되어 있으면 해당 채널로 알립니다. 웹훅이 없으면 등록된 운영자 메일로 시간당 한 번 경보를 보냅니다. 점검 기록은 `journalctl -t bcs-host-guard`에 남습니다.

```bash
sudo install -m 644 web/deploy/bcs-web-restart.{service,timer} web/deploy/bcs-web-memory-alert@.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo install -m 644 web/deploy/bcs-web-memory.cron /etc/cron.d/bcs-web-memory
sudo systemctl enable --now bcs-web-restart.timer
systemctl list-timers --all bcs-web-restart.timer
```

## 검색엔진 등록과 변경 알림

네이버 서치어드바이저, Google Search Console, Bing 웹마스터 도구가 주는 소유확인 값을 웹 서비스의 `NAVER_SITE_VERIFICATION`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` 환경변수에 넣고 웹을 재시작하면 모든 공개 페이지에 확인 태그가 들어갑니다. 확인을 마치면 세 곳에 `/sitemap.xml`을 제출하고, 네이버에는 `/rss.xml`도 제출합니다.

하루 한 번 [indexnow.mjs](web/scripts/indexnow.mjs)가 최근에 바뀐 페이지 주소를 [IndexNow](https://www.indexnow.org/documentation)로 Bing과 네이버 등에 알립니다. 결과는 `journalctl -t bcs-indexnow`에 남습니다. 모든 페이지의 제목이나 설명을 바꾼 릴리스 뒤에는 `--all`을 붙여 한 번 더 실행합니다.

```bash
sudo install -m 644 web/deploy/bcs-indexnow.cron /etc/cron.d/bcs-indexnow
```

## Node.js 보안 패치

2026-10-22 확인 기준으로 24.x의 최신 공식 보안 릴리스는 [24.22.1](https://nodejs.org/en/blog/release/v24.22.1)입니다. `web/.nvmrc`는 이 버전을 고정하고 `web/package.json`과 잠금 파일의 `engines`는 `>=24.22.1 <25`를 요구합니다. nvm은 셸의 실행 파일을 선택하며 `engines`는 설치 시 요구사항이므로, 이 설정을 바꾸는 것만으로 이미 실행 중인 서비스가 업데이트되지는 않습니다. 저장소에 Dockerfile/Compose나 활성 CI는 없고 GitHub Actions는 계속 비활성 상태입니다.

승인된 수동 배포 때 빌드 호스트와 서비스 호스트의 Node를 `.nvmrc` 버전으로 맞춥니다. 셸의 `node --version` 외에도 PM2 템플릿의 두 `interpreter`(`/usr/bin/node`) 또는 실제 systemd unit의 `ExecStart`에 지정된 실행 파일을 직접 `--version`으로 확인합니다. nvm 설치 경로를 사용한다면 해당 서비스 설정도 검토한 절대 경로로 맞춥니다. 대상 OS와 아키텍처에서 `npm ci`, 검사, 테스트, 빌드를 통과한 릴리스를 준비합니다. 이 절차는 Node 24를 사용하는 `web/` 대상입니다. 다른 메이저의 레거시 서비스는 실행 버전부터 확인하며, 지원 종료 버전이라면 네이티브 모듈과 라이브러리의 지원 범위, 테스트와 빌드로 호환성을 확인한 뒤 메이저를 전환합니다.

Node만 패치하는 이 변경에는 DB 마이그레이션이나 데이터 이관이 필요하지 않습니다. 릴리스를 반영한 뒤 이미 운영 중인 웹, 결제 워커와 이메일 워커를 함께 재시작합니다. PM2 템플릿의 웹, 결제 이름은 `bitcoin-center-seoul-web`, `bitcoin-center-seoul-payments`이며, systemd 운영에서는 `bitcoin-center-seoul-email`도 확인합니다. PM2 데몬도 이전 Node를 사용 중이면 해당 데몬과 부팅 시 실행 경로를 갱신합니다. 재시작 뒤 Linux의 `/proc/<PID>/exe --version`으로 각 프로세스가 실제 사용하는 바이너리 버전을 확인하고, 공개 페이지, 관리자 인증, 워커 상태를 점검합니다. 운영 서버 업데이트와 재시작은 별도 승인된 배포 작업입니다.

## 전환 순서

1. 릴리스 커밋과 서버 설정을 확정합니다. 기존 서비스와 데이터 경로를 확인하고, 기존 환경변수 파일을 열거나 비밀값을 출력하지 않습니다.
2. PostgreSQL 호스트, 지원 버전, TLS, 접근 역할, 백업을 확정합니다. 콘텐츠, 관리자 세션, 상거래 데이터의 현재 저장소는 PostgreSQL입니다. 이전 SQLite는 이관 원본으로만 보관합니다. 작은 EC2의 여유 디스크, 메모리를 확인하기 전 같은 호스트에 PostgreSQL을 설치하거나 빌드하지 않습니다. 빌드는 별도의 호환 Linux 환경에서 할 수 있습니다.
3. 운영 절차에 따라 PostgreSQL `pg_dump`와 **전체 공용 업로드**를 같은 배치 ID로 보관합니다. 업로드 `restore-check`와 별도 PostgreSQL DB의 `pg_restore` 복구 연습을 모두 통과해야 합니다. 이전 SQLite 콘텐츠 이관이 필요한 경우 읽기 전용 SQLite 스냅샷도 별도로 보관합니다. 최종 백업, 마이그레이션, 전환 동안 관리자와 주문 쓰기, 웹훅 처리 및 결제 워커를 정지합니다. 로컬 `review -- import`는 운영 데이터 이전에 사용하지 않습니다.
4. 배포 호스트와 같은 OS, 아키텍처에서 `web/.nvmrc`의 Node 24.22.1과 잠금 파일로 `npm ci`, `__NEXT_PROCESSED_ENV=true npm run check`, `__NEXT_PROCESSED_ENV=true npm run build`를 수행합니다. 설치, 타입 검사, 빌드 전 Prisma client가 자동 생성됩니다. DB 접속이나 환경 파일은 생성에 필요하지 않습니다. Sharp 및 이관 도구의 SQLite 네이티브 모듈을 포함한 macOS 산출물을 Linux에 그대로 배포하지 않습니다.
5. 보호된 `commerce.env`와 별도 관리자 검증값 파일을 준비합니다. 운영 절차의 명시적 Node `--env-file` 명령으로 `db:deploy`에 해당하는 `prisma migrate deploy`를 실행하고 migration 상태를 확인합니다. 이전 SQLite 콘텐츠가 아직 PostgreSQL에 없다면 검증된 사본으로 `content:backfill` dry-run, apply, verify를 여기서 완료하고 관리자 재로그인을 준비합니다. 이미 PostgreSQL 콘텐츠가 있으면 자동 이관을 건너뛰고 현재 행을 보존합니다. `db:migrate`, `db:seed`, `db push`는 운영 릴리스 명령이 아닙니다. 데모 seed는 재고를 초기화하므로 운영에서 실행하지 않습니다.
6. standalone 서버, `public`, `.next/static`과 함께 **워커/백업 스크립트, `src/server`, 생성한 `src/generated/prisma`, `tsconfig.json`, `prisma.config.ts`, `prisma/`, 잠금 파일과 전체 검증 의존성(`tsx`, Prisma CLI 포함)**을 릴리스에 넣습니다. 전체 `web/` 소스와 호환 `node_modules`를 비공개 릴리스 경로에 보관하는 방식이 기준이며 비밀 파일, 로컬 DB, 검토 자료는 제외합니다. 웹은 루프백 단일 프로세스, 결제 워커는 PM2의 별도 단일 프로세스입니다.
7. `nginx -t`, HTTPS, 두 신뢰 프록시 설정과 `X-BCS-Client-IP`, 관리자 로그인, 로그아웃, 업로드, 비로그인 상품 이미지와 비공개 이미지 차단을 확인합니다. 웹훅 토큰 경로가 access/error 로그에 남지 않는지 등록 전에 확인합니다. 정식 공개 시 `BCS_PUBLIC_INDEXING=true`와 robots.txt, 메타데이터를 확인합니다. 실제 결제나 이메일 발송을 검증에 포함하지 않습니다.
8. 결제 워커는 첫 실행부터 개인정보 보존기간 정리를 적용합니다. 시작 전에 보호된 환경 파일을 Node `--env-file`로 로드하여 `scripts/privacy-retention.ts`를 **`--apply` 없이** 실행하고 대상 건수, 완료 여부를 기록합니다. 분쟁, 법적 보존 대상의 hold를 검토하고, 예상 밖 후보가 있으면 워커를 시작하지 않습니다. 같은 배치의 DB, 업로드 복구 검증도 먼저 완료합니다.
9. 실제 서비스의 이메일 모드와 기존 큐 워커를 확인합니다. PM2 템플릿의 `EMAIL_MODE=capture`는 발송하지 않는 검토 기본값입니다. 이미 운영 중인 SMTP 설정은 보존하고, 새 SMTP 전환은 계정 설정, 수신자, 재시도 정책을 검증한 뒤 별도로 적용합니다. 캡처 모드라면 담당자가 저장된 문의를 확인하는 절차를 정하고 SMTP 전달 완료로 안내하지 않습니다. 비밀값과 고객 정보는 출력하지 않습니다. 고객 주문 메일 변경을 적용할 때는 마이그레이션 전에 기존 웹·결제·메일 워커의 새 작업 접수를 중지하고 이미 SMTP로 전송 중인 요청만 마무리합니다. 기존 미발송 접수·확인 중·만료·취소·배송 안내는 발송 제외로 보관합니다.
10. 승인된 시점에 트래픽과 워커를 전환하고 웹 오류, 워커 마지막 성공/전체 순회 시각, `privacy.maintenance` 결과, 백업 상태를 각각 확인합니다. 기존 systemd 운영 서버는 검증된 unit으로 같은 단일 프로세스 구성을 유지할 수 있습니다. 문제가 생기면 아래 운영 절차대로 웹과 워커를 함께 되돌립니다. DB rollback은 호환성 검토 없이 실행하지 않으며 전환 후 주문, 결제, 업로드는 별도 보존합니다.

## GTM 빌드 설정

운영 빌드에는 아래 공개 설정을 함께 넣습니다. 서버 실행 시점에만 설정하면
기존 클라이언트 산출물에 반영되지 않습니다. 재배포할 때도 같은 설정을 유지합니다.

```bash
NEXT_PUBLIC_GTM_ID=GTM-PDMNB37Z \
NEXT_PUBLIC_ANALYTICS_APPROVED=true \
__NEXT_PROCESSED_ENV=true npm run build
```

관리자와 주문 확인 페이지에는 GTM을 싣지 않으며 분석용 Google CSP 허용도
추가하지 않습니다. [분석 설정과 검증](web/docs/analytics.md)을 함께 확인합니다.

## 기존 배포 파일

루트 `deploy.sh`는 EC2 안에서 `origin/main`으로 작업 트리를 초기화하고 기존 Vite 앱을 빌드하는 레거시 스크립트입니다. 새 `web/` 배포에 사용하지 않습니다. `upload-to-ec2.sh`도 `rsync --delete`로 운영 DB, 업로드를 지울 수 있어 사용하지 않습니다.

GitHub Actions는 사용하지 않으며 기존 워크플로는 `.github/workflows/deploy.yml.disabled`로 보존합니다. 푸시는 배포 절차가 아닙니다.

## 콘텐츠 반영

코드 릴리스에는 운영 DB, 업로드, 후기 초기 데이터를 포함하지 않습니다. 현재 콘텐츠, 운영 상태, 관리자 세션은 PostgreSQL에 있습니다. 이전 SQLite `events.db`를 이관해야 하는 첫 전환이라면 먼저 검증된 SQLite 스냅샷, 전체 이미지를 만들고, `content:backfill` dry-run→`--apply`→`--verify`를 별도 PostgreSQL DB에서 연습합니다. 이미 PostgreSQL 콘텐츠가 있거나 원본과 다르면 도구가 충돌로 멈춥니다. 이전 세션 토큰은 이관하지 않습니다. 운영 복구에는 PostgreSQL custom dump와 업로드 archive를 한 쌍으로 사용합니다. `reviews:import`는 과거 SQLite 번들 준비 도구일 뿐 현재 사이트에 직접 쓰지 않습니다.

동일 잠금 파일, Node ABI의 호환성을 확인한 릴리스는 이전 릴리스의 검증된 Linux 네이티브 의존성을 재사용할 수 있습니다. 새 JavaScript 산출물과 정적 파일을 분리해 전송하고, 격리된 Linux 서비스에서 Prisma, Sharp, 공개 페이지를 확인한 뒤 전환합니다. 의존성 또는 ABI가 바뀌면 Linux에서 다시 설치, 검증합니다.
