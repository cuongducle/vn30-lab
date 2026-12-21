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
$("strategy").append(...keys.map((k) => new Option(names[k], k)));
$("scope").onchange = $("side").onchange = $("strategy").onchange = render;
$("reset").onclick = () => {
  $("scope").value = $("side").value = $("strategy").value = "";
  render();
};
$("ticket").querySelector("button").onclick = () => $("ticket").close();
function clear(message) {
  data = null;
  $("content").hidden = true;
  $("date").replaceChildren();
  $("detail").close();
  $("ticket").close();
  $("flow").replaceChildren();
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

  $("health").textContent = alerts.join(" · ");
  $("overview").hidden = !!historyMode;
  $("title").textContent = historyMode
    ? "Nhật ký giao dịch"
    : "Giao dịch VN30F1M";
  $("sub").textContent =
    "Giả lập · VN30F1M · " +
    list.length +
    " phiên · Đến " +
    day(s.day) +
    (data.public ? "" : " · Đóng cửa " + fmt(books.buy_hold.close) + " điểm");
  $("flow").hidden = !!historyMode;
  $("filters").hidden = historyMode !== 1;
  if (historyMode >= 2) {
    analytics(list, cap);
    mobileLabels();
    return;
  }
  trading(list, cap);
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
function month(code) {
  return code.slice(4) + "/" + code.slice(0, 4);
}
function position(n) {
  return n ? (n > 0 ? "Long " : "Short ") + Math.abs(n) + " HĐ" : "Đứng ngoài";
}
function action(x) {
  const n = x.fill_contracts,
    after = x.contracts,
    before = after - n;
  if (!n)
    return x.roll ? "Chuyển kỳ" : after ? "Giữ nguyên" : "Không giao dịch";
  const side = n > 0 ? "Long" : "Short",
    old = n > 0 ? "Short" : "Long";
  if (!before) return "Mở " + side;
  if (!after) return "Đóng " + old;
  if (before * after < 0)
    return (
      "Đóng " +
      old +
      " " +
      Math.abs(before) +
      " → mở " +
      side +
      " " +
      Math.abs(after)
    );
  return Math.abs(after) > Math.abs(before) ? "Tăng " + side : "Giảm " + old;
}
function mobileLabels() {
  const labels = Array.from(
    $("table").querySelectorAll("th"),
    (c) => c.textContent,
  );
  for (const row of $("table").querySelectorAll("tbody tr")) {
    Array.from(row.cells).forEach(
      (cell, i) => (cell.dataset.label = labels[i] || ""),
    );
  }
}
function trading(list, cap) {
  const journal = historyMode === 1,
    latest = list.at(-1);
  const totals = [0, 0, 0];
  const items = [];
  for (let i = list.length - 1; i >= (journal ? 0 : list.length - 1); i--) {
    const session = list[i];
    if (journal && $("scope").value && session !== latest) continue;
    for (const k of keys) {
      const x = session.books[k],
        n = x.fill_contracts;
      const type = n > 0 ? "buy" : n < 0 ? "sell" : x.roll ? "roll" : "idle";
      if (
        journal &&
        (($("strategy").value && $("strategy").value !== k) ||
          ($("side").value &&
            ($("side").value === "roll" ? !x.roll : $("side").value !== type)))
      )
        continue;
      const prev = list[i - 1]?.books[k]?.nav ?? cap;
      items.push({
        k,
        x,
        type,
        n,
        date: session.day,
        net: x.nav - prev,
        fee: x.fill_cost + x.roll_cost + x.other_cost,
      });
      if (n) totals[n > 0 ? 0 : 1] += Math.abs(n);
      else if (!x.roll) totals[2]++;
    }
  }
  items.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Math.abs(b.n) - Math.abs(a.n) ||
      b.net - a.net,
  );
  if (!journal) {
    $("flow").innerHTML = ["Mua", "Bán", "Không khớp lệnh"]
      .map((label, i) => {
        const found = items.filter((r) =>
          i === 0 ? r.n > 0 : i === 1 ? r.n < 0 : r.type === "idle",
        );
        return `<button data-side="${["buy", "sell", "idle"][i]}" class="metric m${i}"><span><i>${["↗", "↘", "—"][i]}</i>${label}</span><strong>${totals[i]} <small>${i === 2 ? "chiến lược" : "HĐ"}</small></strong><em>${found.map((r) => names[r.k]).join(" · ") || "Không có"}</em></button>`;
      })
      .join("");
    $("flow").onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      $("scope").value = "day";
      $("side").value = btn.dataset.side;
      $("strategy").value = "";
      tabs[1].click();
    };
  }
  $("label").textContent = journal
    ? "Hoạt động đến " + day(latest.day)
    : "Lệnh và vị thế · " + day(latest.day).slice(0, 5);
  $("note").textContent = journal
    ? items.length + " dòng · Mới nhất trước"
    : "Chọn chiến lược để xem chi tiết";
  const headers = [
    "Chiến lược",
    ...(journal ? ["Phiên"] : []),
    "Lệnh khớp",
    "Vị thế cuối phiên",
    "Lãi/lỗ phiên (₫)",
    ...(journal ? ["Chi phí (₫)"] : ["Lũy kế (₫)", "Tỷ suất"]),
    ...(!data.public && !journal
      ? ["Mục tiêu " + day(latest.following).slice(0, 5)]
      : []),
  ];
  $("table").innerHTML =
    "<thead><tr>" +
    headers.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    items
      .map(({ k, x, n, date, fee, net }, idx) => {
        const total = x.nav - cap;
        const order = n
          ? (n > 0 ? "Mua " : "Bán ") + Math.abs(n) + " HĐ"
          : action(x);
        return `<tr data-index="${idx}"><td><button class="inspect">${dot(k)}${names[k]} <span>›</span></button></td>${journal ? "<td>" + day(date) + "</td>" : ""}<td><span class="badge ${cls(n)}">${order}</span>${n ? "<small>" + action(x) + "</small>" : ""}${x.roll && n ? "<small>Chuyển kỳ</small>" : ""}</td><td>${position(x.contracts)}${x.contracts ? "<small>Kỳ hạn " + month(x.contract) + "</small>" : ""}</td><td class="${cls(net)}"><b>${signed(net)}</b></td>${journal ? "<td>" + fmt(fee) + "</td>" : '<td class="' + cls(total) + '">' + signed(total) + '</td><td class="' + cls(total) + '">' + signed((100 * total) / cap) + "%</td>"}${!data.public && !journal ? "<td>" + (x.missed ? "Bỏ lỡ" : x.status === "live" ? badge(x.target) : "Đã dừng") + "</td>" : ""}</tr>`;
      })
      .join("") +
    "</tbody>";
  if (!items.length)
    $("table").innerHTML =
      "<tbody><tr><td>Không có giao dịch phù hợp.</td></tr></tbody>";
  mobileLabels();
  $("table").onclick = (e) => {
    const row = e.target.closest("tr[data-index]");
    if (!row || historyMode >= 2) return;
    const { k, x, n, date, fee, net } = items[row.dataset.index];
    const details = [
      ["Phiên", day(date)],
      ["Sản phẩm", "VN30F1M"],
      ["Kỳ hạn cuối phiên", month(x.contract)],
      ["Đầu phiên", position(x.contracts - n)],
      ["Lệnh khớp", n ? (n > 0 ? "Mua " : "Bán ") + Math.abs(n) + " HĐ" : "—"],
      ["Thao tác", action(x)],
      ["Chuyển kỳ", x.roll ? "Có" : "Không"],
      ["Cuối phiên", position(x.contracts)],
      ...(!data.public && n ? [["Giá khớp", fmt(x.fill_price)]] : []),
      [
        "Phí khớp / chuyển kỳ / khác",
        [x.fill_cost, x.roll_cost, x.other_cost].map(fmt).join(" / "),
      ],
      ["Tổng chi phí", fmt(fee) + " ₫"],
      ["Lãi/lỗ phiên sau phí", signed(net) + " ₫"],
      ["Tài sản cuối phiên", fmt(x.nav) + " ₫"],
    ];
    $("summary").innerHTML =
      "<h3>" +
      names[k] +
      "</h3>" +
      details
        .map(
          ([key, v]) =>
            '<div class="row"><small>' + key + "</small><b>" + v + "</b></div>",
        )
        .join("");
    $("ticket").showModal();
  };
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
