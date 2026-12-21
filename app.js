import { stats } from "./stats.js";
import { plot } from "./chart.js";

const $ = (id) => document.getElementById(id),
  names = {
    llm_regime: "AI điều phối",
    dsa_zai: "AI thuần",
    ma_single_50_long: "MA50",
    dsa_ma50: "AI + MA50",
    buy_hold: "Mua và giữ",
  },
  keys = Object.keys(names),
  colors = ["#009580", "#5377de", "#9467cd", "#d3a02f", "#ec6952"];
const fmt = (n) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 }),
  signed = (n) => (n > 0 ? "+" : "") + fmt(n),
  cls = (n) => (n > 0 ? "pos" : n < 0 ? "neg" : ""),
  day = (s) => s.split("-").reverse().join("/"),
  dot = (k) =>
    '<i class="dot" style="background:' + colors[keys.indexOf(k)] + '"></i>',
  badge = (n) =>
    '<span class="badge ' +
    cls(n) +
    '">' +
    (n
      ? (n > 0 ? "LONG " : "SHORT ") + fmt(Math.abs(n) * 100) + "%"
      : "Đứng ngoài") +
    "</span>";

let data,
  historyMode = 0,
  request = 0;
const hidden = new Set();
const tabs = document.querySelectorAll(".tabs button");
tabs.forEach(
  (button, n) =>
    (button.onclick = () => {
      historyMode = n;
      tabs.forEach((b, i) => b.classList.toggle("on", i === n));
      render();
    }),
);
$("date").onchange = render;
$("period").onchange = render;
document.querySelector(".title button").onclick = load;
document.querySelector("dialog button").onclick = () => $("detail").close();
$("legend").onclick = (e) => {
  const k = e.target.closest("button")?.dataset.key;
  if (!k) return;
  if (hidden.has(k)) hidden.delete(k);
  else if (hidden.size < keys.length - 1) hidden.add(k);
  render();
};
function clear(message) {
  data = null;
  $("content").hidden = true;
  $("date").replaceChildren();
  $("detail").close();
  for (const id of ["signal", "chart", "table", "reasons", "sub", "health"])
    $(id).replaceChildren();
  $("msg").textContent = message;
}
async function load() {
  const id = ++request;
  try {
    const r = await fetch("./snapshot.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error();
    const d = await r.json();
    if (id !== request) return;
    if (d.version !== 1 || !Array.isArray(d.sessions) || !(d.capital > 0))
      throw Error();
    if (!d.sessions.length) return clear("Chưa có phiên hoàn tất");
    const old = $("date").value,
      follow = !data || old === data.sessions.at(-1)?.day;
    data = d;
    $("date").replaceChildren(
      ...d.sessions
        .slice()
        .reverse()
        .map((s) => new Option("Phiên " + day(s.day), s.day)),
    );
    if (!follow && d.sessions.some((s) => s.day === old)) $("date").value = old;
    $("msg").textContent = "";
    $("content").hidden = false;
    render();
  } catch {
    if (id === request)
      clear("Không thể xác minh sổ giao dịch. Đã ẩn kết quả và tín hiệu.");
  }
}
function render() {
  if (!data) return;
  const list = data.sessions.filter((s) => s.day <= $("date").value),
    s = list.at(-1),
    books = s.books,
    cap = data.capital,
    reg = s.info.regimes,
    ai = s.info.decisions;
  const now = new Date(Date.now() + 7 * 3600000).toISOString(),
    latest = data.sessions.at(-1);
  const alerts = [];
  if (s.day !== latest.day) alerts.push("Đang xem lịch sử");
  if (now.slice(0, 16) >= latest.following + "T17:45")
    alerts.push("Chưa có dữ liệu phiên " + day(latest.following));
  if (s.warnings.length) alerts.push("Thiếu nhận định AI hoặc sổ đã dừng");
  if (list.length < 20) alerts.push("Mẫu nhỏ, chưa đủ để đánh giá chiến lược");
  $("health").textContent = alerts.join(" · ");
  $("overview").hidden = !!historyMode;
  $("title").textContent = historyMode
    ? "Nhật ký giao dịch"
    : "Hiệu quả chiến lược";
  $("sub").textContent =
    "VN30F1M   ·   " +
    list.length +
    " phiên   ·   Giá đóng cửa " +
    fmt(books.buy_hold.close ?? 0) +
    " điểm";
  $("label").textContent = historyMode
    ? "Biến động vị thế"
    : "Xếp hạng chiến lược";
  $("note").textContent = historyMode
    ? "Số âm là bán, số dương là mua"
    : "Vị thế cuối phiên " +
      day(s.day).slice(0, 5) +
      " → Mục tiêu " +
      day(s.following).slice(0, 5);
  if (data.public) {
    $("sub").textContent =
      "VN30F1M · " + list.length + " phiên · Kết quả giả lập đến " + day(s.day);
    $("note").textContent = historyMode
      ? "Số âm là bán, số dương là mua"
      : "Lũy kế sau chi phí";
  }
  const heads = historyMode
    ? [
        "Chiến lược",
        "Phiên",
        "Mã HĐ",
        "Chuyển kỳ",
        "Chi phí (đ)",
        "HĐ khớp",
        ...(data.public ? [] : ["Giá khớp"]),
        "HĐ cuối phiên",
        "Lãi/lỗ phiên (đ)",
      ]
    : [
        "Chiến lược",
        "Tài sản (đ)",
        "Lãi/lỗ (đ)",
        "Tỷ suất",
        "HĐ cuối phiên",
        data.public ? "Chi phí phiên (đ)" : "Mục tiêu",
      ];
  if (historyMode >= 2) {
    analytics(list, cap);
    return;
  }
  let rows = "";
  for (let i = list.length - 1; i >= (historyMode ? 0 : list.length - 1); i--) {
    const b = list[i].books;
    for (const k of keys.slice().sort((a, c) => b[c].nav - b[a].nav)) {
      let x = b[k],
        p = x.nav - cap,
        q = x.nav - (list[i - 1]?.books[k].nav ?? cap);
      rows +=
        "<tr><td>" +
        dot(k) +
        names[k] +
        "</td>" +
        (historyMode
          ? `<td>${day(list[i].day)}</td><td>${x.contract}</td><td>${x.roll ? "Có" : "—"}</td><td>${fmt(x.fill_cost + x.roll_cost + x.other_cost)}</td><td>${signed(x.fill_contracts)}</td>${data.public ? "" : "<td>" + (x.fill_price ? fmt(x.fill_price) : "—") + "</td>"}<td>${signed(x.contracts)}</td><td class="${cls(q)}">${signed(q)}</td>`
          : `<td>${fmt(x.nav)}</td><td class="${cls(p)}"><b>${signed(p)}</b></td><td class="${cls(p)}">${signed((p / cap) * 100)}%</td><td>${signed(x.contracts)}</td><td>${data.public ? fmt(x.fill_cost + x.roll_cost + x.other_cost) : x.missed ? "Bỏ lỡ" : x.status === "live" ? badge(x.target) : "Đã dừng"}</td>`) +
        "</tr>";
    }
  }
  $("table").innerHTML =
    "<thead><tr>" +
    heads.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows +
    "</tbody>";
  if (historyMode) return;
  if (data.public) {
    const ordered = keys.slice().sort((a, b) => books[b].nav - books[a].nav);
    const best = ordered[0],
      gain = books[best].nav - cap;
    const tied = ordered.filter((k) => books[k].nav === books[best].nav);
    $("signal").innerHTML =
      `<h2>HIỆU QUẢ CAO NHẤT</h2><h3>${tied.length === 1 ? names[best] : tied.length + " chiến lược đồng hạng"}</h3><p>Lũy kế đến ${day(s.day)}</p><h3>${signed(gain)} ₫</h3><div class="row">Tỷ suất <b>${signed((gain / cap) * 100)}%</b></div><div class="row">So với mua và giữ <b>${signed(books[best].nav - books.buy_hold.nav)} ₫</b></div><p>Giao dịch mô phỏng. Kết quả quá khứ không đảm bảo lợi nhuận tương lai.</p>`;
  } else {
    const state = {
      DOWN: "Xu hướng giảm",
      UP: "Xu hướng tăng",
      VOLATILE: "Biến động mạnh",
      RANGE: "Đi ngang",
      UNCLEAR: "Chưa rõ xu hướng",
    };
    $("signal").innerHTML =
      `<h2>✦ &nbsp; TÍN HIỆU AI</h2><h3>${state[reg?.action] || "Chưa có nhận định"}</h3><p>Dự kiến cho phiên ${day(s.following)}</p>` +
      ["llm_regime", "dsa_zai"]
        .map(
          (k) =>
            '<div class="row">' +
            names[k] +
            (books[k].status !== "live"
              ? "Đã dừng"
              : books[k].missed
                ? "Bỏ lỡ"
                : badge(books[k].target)) +
            "</div>",
        )
        .join("") +
      '<button id="explain">Xem lý do của AI &nbsp; →</button>';
    $("explain").onclick = () => $("detail").showModal();
    $("reasons").replaceChildren();
    for (const [label, obj] of [
      ["AI điều phối", reg],
      ["AI thuần", ai],
    ]) {
      let h = document.createElement("h4"),
        p = document.createElement("p");
      h.textContent =
        label +
        (obj
          ? " · " +
            new Date(obj.recorded_at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })
          : "");
      p.textContent = obj?.reason || obj?.action || "Không có dữ liệu";
      $("reasons").append(h, p);
    }
  }
  const count = Number($("period").value) || list.length;
  const slice = list.slice(-count),
    prior = list.at(-count - 1);
  const base = Object.fromEntries(
    keys.map((k) => [k, prior?.books[k].nav ?? cap]),
  );
  slice.unshift({
    start: true,
    books: Object.fromEntries(keys.map((k) => [k, { nav: base[k] }])),
  });
  plot(slice, base, {
    keys: keys.filter((k) => !hidden.has(k)),
    all: keys,
    colors,
    names,
    dot,
    day,
    fmt,
    signed,
    $,
  });
}
function analytics(list, cap) {
  const pair = historyMode === 3;
  $("title").textContent = pair ? "Đối chứng cùng kỳ" : "Rủi ro và chi phí";
  $("label").textContent = pair
    ? "AI và quy tắc định sẵn"
    : "Thống kê từ đầu kỳ";
  $("note").textContent = pair
    ? "Hai sổ riêng từ " +
      day(data.controlStart) +
      " · cùng vốn và cách khớp lệnh"
    : "Phiên thắng chỉ tính khi có vị thế · Sharpe bỏ phiên đầu";
  const cols = [
    "Chiến lược",
    "Lãi/lỗ (đ)",
    "Giảm tối đa",
    "Sharpe",
    "Phiên thắng / có vị thế",
    "Chi phí (đ)",
    "So với mua giữ (đ)",
  ];
  const days = pair ? list.filter((s) => s.day >= data.controlStart) : list;
  if (pair && (!days.length || days.some((s) => !s.pair))) {
    $("table").innerHTML =
      "<tbody><tr><td>Chưa đủ dữ liệu đối chứng</td></tr></tbody>";
    return;
  }
  const rows = (pair ? ["paired_ai", "rules"] : keys).map((k) => {
    const series = days.map((s) => (pair ? s.pair : s.books)[k]);
    const m = stats(series, cap),
      nav = series.at(-1).nav;
    return [
      names[k] ?? (k === "rules" ? "Quy tắc" : "AI điều phối"),
      signed(nav - cap),
      fmt(100 * m.drawdown) + "%",
      m.sharpe === null ? "—" : fmt(m.sharpe),
      m.wins + " / " + m.active,
      fmt(m.cost),
      pair ? "—" : signed(nav - days.at(-1).books.buy_hold.nav),
    ];
  });
  $("table").innerHTML =
    "<thead><tr>" +
    cols.map((c) => "<th>" + c + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody>";
}
load();
setInterval(load, 60000);
window.onresize = render;
