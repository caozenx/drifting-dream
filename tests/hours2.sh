# 各河段同几个时辰：zsh tests/hours2.sh <天气> <日期> "段…" "时…" → tests/out/sheet.png
cd ${0:A:h}/..; w=$1; export NOW=$2 VW=900 VH=500; L=(a b c d e f g h i j k l); i=1; J=(); for s in ${=3}; do for h in ${=4}; do J+=("$L[$i]:$s:$h:$w"); i=$((i+1)); done; done; n=${#${=4}}; rm -f tests/out/sp_[a-l].jpg
for k in 1 4 7 10; do [ $k -le $#J ] && (timeout 60 node tests/spots.mjs ${J[$k,$((k+2))]} > /dev/null &) ; done; while pgrep -f "node tests/spots.mjs" >/dev/null; do sleep 0.5; done; python3 tests/sheet.py 'tests/out/sp_[a-l].jpg' $n 620
