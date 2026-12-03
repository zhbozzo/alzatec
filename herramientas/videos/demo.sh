# reinicia el panel en modo demo y anota el camión del comercial (SALFA) que usan las escenas de validar
pkill -f next-server; sleep 1
cd /home/user/alzatec/panel && (env -u PANEL_SA_KEY -u SESSION_SECRET nohup npx next start -p 3200 > /tmp/claude-0/-home-user-alzatec/28890be2-d3e0-5d22-b201-3cee1745a8f7/scratchpad/demo.log 2>&1 &)
sleep 6
curl -s -X POST -b demo=mrojas@alzatec.com localhost:3200/api/camiones -d '{"tipo":"Despacho","fecha":"2026-12-03","hora":"14:00","bloques":2,"cliente":"SALFA","obra":"HOSPITAL SUR","cotizacion":"29210","toneladas":6,"familia":"M"}' -o /dev/null -w "demo lista %{http_code}\n"
