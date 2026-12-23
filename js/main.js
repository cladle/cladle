// 画面の切り替え・ボタンの配線・データの読み込みと起動
"use strict";
// ---- 画面切り替え ----
let view = "daily", backTo = "daily", navReady = false;
const VIEW_NAME = { zukan: "図鑑", howto: "遊び方", about: "データ", extra: "番外編" };
// 画面を切り替えるたびにブラウザの履歴に1つ積む（図鑑の階層の移動は積まない）。スマホの戻る操作で直前の画面へ戻れる
function setHdr() { document.documentElement.style.setProperty("--hdr", Math.round($("header").getBoundingClientRect().bottom) + "px"); }
function setView(v, fromPop) {
  if (v !== view) backTo = view;  // ×や、？・！をもう一度押したときに戻る先
  if (navReady && !fromPop && v !== view) try { history.pushState({ v, d: (history.state?.d || 0) + 1 }, ""); } catch (e) {}
  view = v;
  const over = !!VIEW_NAME[v];  // 板で開く画面か
  $("#panel").hidden = $("#panelScrim").hidden = !over; $("#viewName").textContent = VIEW_NAME[v] || ""; document.body.classList.toggle("panel-open", over); if (over) setHdr();
  document.querySelectorAll("nav button[data-v]").forEach(b => b.setAttribute("aria-selected", b.dataset.v === v));
  document.querySelectorAll(".ico").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
  $("#game").hidden = false; $("#zukan").hidden = v !== "zukan"; $("#about").hidden = v !== "about"; $("#howto").hidden = v !== "howto"; $("#extra").hidden = v !== "extra";  // 板を開いている間も、下にゲームを残す
  if (v === "extra") $("#extraDoc").innerHTML = extraHTML();
  demoStop(); if (v === "howto") demoPlay();
  if (v === "daily" || v === "free") { if (mode !== v || !G) newGame(v); window.scrollTo(0, 0); }
  else { if (!G) newGame("daily"); $("#panel").scrollTop = 0; }
}

function wire() {
  document.querySelectorAll("nav button[data-v], .ico").forEach(b => b.onclick = () => {
    if (b.classList.contains("ico") && b.dataset.v === view) { goBack(); return; }  // ？・！を開いたままもう一度押すと、元の画面へ
    if (b.dataset.v !== view) { track("tab-" + b.dataset.v); zkSearched = false; } setView(b.dataset.v); });
  // 見出しの三本線：押すとモードの一覧を開く。一覧の外や項目を押す、Esc で閉じる
  const hdr = $("header"), mb = $("#menuBtn"), menu = open => { hdr.classList.toggle("open", open); mb.setAttribute("aria-expanded", open); };
  mb.onclick = e => { e.stopPropagation(); menu(!hdr.classList.contains("open")); };
  document.addEventListener("click", e => { if (!e.target.closest("#menuBtn")) menu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
  $("#navLevel").onclick = () => $("#level").click();
  // タイトルを押すと、ふつうモードの今日の動物へ戻る
  $("#home").onclick = e => { e.preventDefault(); menu(false); if (LEVEL !== "normal") { view = "daily"; setLevel("normal"); } else setView("daily"); };
  $("#nextQ").onclick = () => { if (mode === "free") { store.set(KEY("dk-free"), null); newGame("free"); } else setView("free"); };
  $("#closeView").onclick = $("#panelScrim").onclick = goBack;
  addEventListener("popstate", e => { const v = e.state?.v || (backTo in VIEW_NAME ? "daily" : backTo); setView(v, true); });
  const inp = $("#guess");
  inp.addEventListener("input", showSugg);
  inp.addEventListener("keydown", e => {
    const u = $("#sugg");
    const tab = e.key === "Tab" && !u.hidden && cur.length;  // PCでは Tab（戻るは Shift+Tab）でも候補を選べる
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || tab) { if (!cur.length) return; e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" || (tab && !e.shiftKey) ? 1 : -1) + cur.length) % cur.length;
      u.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", i === sel));
      inp.setAttribute("aria-activedescendant", "o" + sel); }
    else if (e.key === "Enter") { if (!e.isComposing && sel >= 0 && cur[sel]) { e.preventDefault(); choose(cur[sel].s.id); } }
    else if (e.key === "Escape") u.hidden = true;
  });
  $("#sugg").addEventListener("mousedown", e => e.preventDefault());
  $("#sugg").addEventListener("click", e => { const li = e.target.closest("li"); if (li?.dataset.id) choose(li.dataset.id); });
  document.addEventListener("click", e => {
    if (!e.target.closest(".inputbox")) $("#sugg").hidden = true;
    const z = e.target.closest("[data-zk]"); if (z) { zukanGo(z.dataset.zk); return; }
    const zr = e.target.closest("[data-zkreveal]"); if (zr) { track("sheet-zukan"); revealInZukan(zr.dataset.zkreveal); return; }
    const b = e.target.closest(".clade, .twig, .clade-mini, .svgnode, .nl, .zk [data-id]:is(button), .sheet-path [data-id]");
    if (b) { e.preventDefault(); track(N[b.dataset.id]?.kind === "species" ? "sheet-species" : "sheet-clade"); openSheet(b.dataset.id); return; }
    const lk = e.target.closest(".lookup a"); if (lk) track("lookup-" + ({ Wikipedia: "wikipedia", GBIF: "gbif" }[lk.textContent] || "image"));
    const hb = e.target.closest(".hintbtn"); if (hb) { useHint(+hb.dataset.hint); return; }
    const ab = e.target.closest("[data-act]"); if (ab) { act(ab); return; }
    if (e.target.id === "copy") copyShare();
    if (e.target.id === "xpost") track(mode + "-share-x");
    if (e.target.id === "again") { store.set(KEY("dk-free"), null); newGame("free"); }
    if (e.target.id === "goFree") setView("free");
    const mc = e.target.closest("[data-mode]"); if (mc) { if (mc.dataset.mode === LEVEL) setView("daily"); else setLevel(mc.dataset.mode); return; }
    if (e.target.id === "backNormal") { setLevel("normal"); return; }
    if (e.target.id === "toZukan") { track("zukan-from-result"); revealInZukan(G.target); }
    if (e.target.id === "closeSheet" || e.target.id === "scrim") closeSheet();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });
  let zkT; $("#zkq").addEventListener("input", e => { clearTimeout(zkT); zkT = setTimeout(() => { ZKQ = e.target.value.trim(); renderZukan(); if (ZKQ && !zkSearched) { zkSearched = true; track("zukan-search"); } }, 200); });
  // 残り回数の行が上のタブの裏に隠れたら、固定した入力欄の右端に残り回数を出す
  new IntersectionObserver(([e]) => $(".inputbox").classList.toggle("hidleft", !e.isIntersecting && e.boundingClientRect.top < innerHeight / 2), { rootMargin: `-${$("header").offsetHeight}px 0px 0px 0px` }).observe($(".status"));
  // 板は見出しの下端から出す。見出しの高さは字体の読み込みで変わり、位置はスクロールで変わるので、実際の下端を測る
  setHdr(); addEventListener("resize", setHdr); new ResizeObserver(setHdr).observe($("header"));
}
// ×・戻る：履歴に積んだ画面があればブラウザの戻ると同じ動き、無ければ直前の画面へ
function goBack() { if (history.state?.d > 0) history.back(); else setView(backTo === view ? "daily" : backTo); }
async function copyShare() {
  const t = shareText(), b = $("#copy");
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ text: t }); track(mode + "-share"); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(t); track(mode + "-share"); b.textContent = "コピーしました"; setTimeout(() => b.textContent = "結果を共有", 2000); }
  catch (e) { const p = $("#shareText"); p.hidden = false; const r = document.createRange(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = "選択しました（長押しでコピー）"; }
}

// ゲキムズのデータ（約20,000種）は大きいので、ボタンに触れた時点や、前にゲキムズで遊んだ人には空いた時間に先に読んでおく
let hardP = null;
function prefetchHard() {
  if (DATA.hard || hardP) return hardP;
  return hardP = loadData(LV_FILE.hard).then(d => DATA.hard = d, e => { hardP = null; throw e; });
}
// 一度組み立てた系統樹はモードごとに取っておき、切り替え直したときは組み立て直さない
const BUILT = {};
async function setLevel(lv) {
  if (lv === LEVEL || !DATA.normal) return;
  const bs = document.querySelectorAll(".level, #navLevel"), off = d => bs.forEach(b => b.disabled = d); off(true);
  try { DATA[lv] ||= await (lv === "hard" ? prefetchHard() : loadData(LV_FILE[lv])); }
  catch (e) { flash(`${LV_NAME[lv] || "ふつうモード"}のデータを読み込めませんでした（${e.message}）`, true); off(false); return; }
  off(false);
  if (lv !== "normal") track("level-" + lv);  // 切り替える前に送る（切り替えた先の印が付かないように）
  BUILT[LEVEL] = { D, N, SP, BUCKETS, BW, MAX, HINT1, HINT2 };
  LEVEL = lv; store.set("dk-level", lv);
  if (BUILT[lv]) ({ D, N, SP, BUCKETS, BW, MAX, HINT1, HINT2 } = BUILT[lv]);
  else { N = {}; SP = []; build(DATA[lv]); }
  applyLevel();
  STATS = { days: {} }; mergeStats(store.get(KEY("dk-stats")));
  G = null; ZK = null; ZKQ = ""; ZKHIT = null; $("#zkq").value = ""; renderZukan();
  setView(view === "about" || view === "howto" || view === "zukan" ? view : view === "free" ? "free" : "daily");
}
function applyLevel() {
  const h = HARD();
  $("#level").setAttribute("aria-pressed", h);
  $("#level").hidden = BIG() && !h;  // 番外編で遊んでいる間はゲキムズのボタンを隠す（戻るのは説明の「ふつうモードに戻る」から）
  $("#navLevel").setAttribute("aria-pressed", h); $("#navLevel").hidden = $("#level").hidden;
  document.documentElement.classList.toggle("hard", h); document.documentElement.classList.toggle("fish", FISH()); document.documentElement.classList.toggle("bird", BIRD()); document.documentElement.classList.toggle("insect", INSECT());
  $("#levelNote").hidden = !BIG();
  if (h) $("#levelNote").innerHTML = `<b>ゲキムズ（試作）</b>：${SP.length.toLocaleString()} 種の動物から出題。同じ属でクリア、そのあと種まで当てられるかに挑戦できます。`;
  if (FISH()) $("#levelNote").innerHTML = `<b>魚編（試作）</b>：魚類 ${SP.length.toLocaleString()} 種から出題。種まで当てれば正解。<button class="back" id="backNormal">ふつうモードに戻る</button>`;
  if (BIRD()) $("#levelNote").innerHTML = `<b>鳥編（試作）</b>：鳥類 ${SP.length.toLocaleString()} 種から出題。種まで当てれば正解。<button class="back" id="backNormal">ふつうモードに戻る</button>`;
  if (INSECT()) $("#levelNote").innerHTML = `<b>昆虫編（試作）</b>：昆虫類 ${SP.length.toLocaleString()} 種から出題。種まで当てれば正解。<button class="back" id="backNormal">ふつうモードに戻る</button>`;
  $("#doc").innerHTML = aboutHTML();
  $("#howtoDoc").innerHTML = howtoHTML();
}
// 予約：data/data.json の meta.next = { from: "YYYY-MM-DD", file } があれば、その日からは次の版のファイルを使う
// （file は今読んだファイルと同じフォルダの中の名前）
// （前もって置いておけば、日付が変わった時点でそろって切り替わる）
const due = data => data.meta.next && data.meta.next.from <= todayJST();
async function loadData(f = LV_FILE.normal) {
  let data;
  for (let i = 0; i < 30; i++) {
    const r = await fetch(f, { cache: "no-cache" });  // 毎回サーバーに「変わった？」と聞く（変わっていなければ取っておいたものを使う）
    if (!r.ok) { if (data) break; throw new Error(r.status); }  // 予約の先のファイルが無い（古い data.json がキャッシュに残っていたときなど）は今の版のまま
    data = await r.json(); if (!due(data)) break; f = new URL(data.meta.next.file, r.url).href;
  }
  return data;
}
loadData().then(async data => {
  DATA.normal = data;
  const m = location.hash.match(/^#?(hard|fish|bird|insect)/), want = m ? m[1] : location.hash === "#normal" ? "normal" : store.get("dk-level") || "normal";
  if (LV_FILE[want] && want !== "normal") try { DATA[want] = await loadData(LV_FILE[want]); LEVEL = want; STATS = { days: {} }; mergeStats(store.get(KEY("dk-stats"))); } catch (e) {}
  build(DATA[LEVEL]); wire(); applyLevel();
  $("#level").onclick = () => setLevel(HARD() ? "normal" : "hard");
  $("#level").addEventListener("pointerdown", () => { if (!HARD()) prefetchHard()?.catch(() => {}); });
  if (!HARD() && store.get("dk-hard-stats")) (window.requestIdleCallback || (f => setTimeout(f, 3000)))(() => prefetchHard()?.catch(() => {}));
  renderZukan();
  $("#doc").innerHTML = aboutHTML();
  $("#howtoDoc").innerHTML = howtoHTML();
  $("#demoPrev").onclick = () => { demoStop(); demoShow(demoI - 1, false); };
  $("#demoNext").onclick = () => { demoStop(); demoShow(demoI + 1, false); };
  $("#demoReplay").onclick = demoPlay;
  const h = location.hash.slice(1).replace(/^(hard|fish|bird|insect)\/?/, "");
  if (h.startsWith("p=")) openShared(h.slice(2));
  else setView(["free", "zukan", "about", "howto", "extra"].includes(h) ? h : "daily");
  try { history.replaceState({ v: view, d: 0 }, ""); } catch (e) {} navReady = true;
  addEventListener("hashchange", () => { const m = location.hash.match(/^#(?:(hard|fish|bird|insect)\/)?p=(.+)$/); if (m && (m[1] || "normal") === LEVEL) openShared(m[2]); });
}).catch(err => {
  $("#board").innerHTML = `<p class="empty">データ（data/data.json）を読み込めませんでした（${esc(err.message)}）。index.html と同じ場所の data フォルダに data.json を置き、ページを再読み込みしてください。</p>`;
});

// ---- 文と文の間のスペース ----
// 「。」「！」「？」のあとに続きの文があるときは半角スペースを入れて読みやすくする（作者の判断、全モード共通）。
// 元のデータの文は変えず、画面に出た文字にだけ入れる。入力欄・共有文の見本・スクリプトには触らない
const SENT_GAP = /([。！？])(?=[^\s。！？」』）)\]、，,.])/g;
function addSentenceGaps(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n =>
    n.parentElement?.closest("script, style, pre, textarea, input") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n; (n = w.nextNode());) { SENT_GAP.lastIndex = 0; if (SENT_GAP.test(n.data)) n.data = n.data.replace(SENT_GAP, "$1 "); }
}
addSentenceGaps(document.body);
new MutationObserver(ms => { for (const m of ms) {
  if (m.type === "characterData") addSentenceGaps(m.target.parentNode || document.body);
  else m.addedNodes.forEach(n => addSentenceGaps(n.nodeType === 3 ? n.parentNode || document.body : n));
} }).observe(document.body, { childList: true, subtree: true, characterData: true });
