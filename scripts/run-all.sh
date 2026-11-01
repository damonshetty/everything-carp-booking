set -x
# Full local suite. All servers bind 127.0.0.1 only. Test login needs ENABLE_TEST_LOGIN=1 (set only here).
cd /workspace/booking/mobile && npx jest 2>&1 | tail -4 && node_modules/.bin/tsc --noEmit -p . && echo TSC_M_OK
cd ../app && node_modules/.bin/tsc --noEmit -p . && echo TSC_A_OK
cd ../mobile && rm -rf dist-web && npm run build:web > /tmp/exp.log 2>&1 && test -f dist-web/serve.json && echo EXPO_OK; fuser -k 8081/tcp; nohup npx serve dist-web -l tcp://127.0.0.1:8081 > /tmp/serve8081.log 2>&1 &
cd ../app && npx next build > /tmp/nb.log 2>&1 && echo NEXT_OK
fuser -k 3100/tcp; sleep 2; ENABLE_TEST_LOGIN=1 NODE_ENV=test PORT=3100 nohup node server.mjs > /tmp/next.log 2>&1 &
sleep 6; curl -s -o /dev/null -w "%{http_code} %{http_code}\n" localhost:3100; curl -s -o /dev/null -w "%{http_code}\n" localhost:8081; curl -s -o /dev/null -w "%{http_code}\n" localhost:8090
fuser -k 8090/tcp; (cd ../mobile/preview && nohup npx serve -l tcp://127.0.0.1:8090 . > /tmp/serve8090.log 2>&1 &)
sleep 3; npx playwright test 2>&1 | tail -25
echo RUN_DONE
