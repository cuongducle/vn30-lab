export function plot(
  list,
  base,
  { keys, all, colors, names, dot, day, fmt, signed, $ },
) {
  const el = $("chart"),
    w = el.clientWidth,
    h = el.clientHeight - 28,
    n = list.length;
  const val = (s, k) => (s.books[k].nav / base[k] - 1) * 100,
    limit =
      Math.ceil(
        Math.max(
          0.1,
          ...list.flatMap((s) => keys.map((k) => Math.abs(val(s, k)))),
        ) * 10,
      ) / 10;
  const x = (i) => (n === 1 ? w / 2 : 60 + (i * (w - 92)) / (n - 1)),
    y = (v) => 10 + ((h - 15) * (1 - v / limit)) / 2;
  let svg =
    '<svg role="img" aria-label="Tỷ suất tích lũy theo phiên" font-size="11" fill="#687990">';
  for (let i = -2; i <= 2; i++) {
    let a = (limit * i) / 2,
      t = y(a);
    svg += `<text x="0" y="${t + 4}">${fmt(a)}%</text><path d="M56 ${t}H${w - 14}" stroke="${i ? "#e2e7ec" : "#bbc8d5"}" stroke-dasharray="4 4"/>`;
  }
  for (let i = 0; i < n; i++)
    if (
      i === n - 1 ||
      (n - i - 1) % Math.ceil(n / Math.max(2, Math.floor(w / 80))) === 0
    )
      svg += `<text x="${x(i)}" y="${h + 20}" text-anchor="middle">${list[i].start ? "Gốc" : day(list[i].day).slice(0, 5)}</text>`;
  keys.forEach((k, j) => {
    let pts = list.map((s, i) => x(i) + "," + y(val(s, k))).join(" "),
      c = colors[all.indexOf(k)];
    svg += `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="${x(n - 1)}" cy="${y(val(list.at(-1), k))}" r="4.5" fill="${c}" stroke="white" stroke-width="2"/>`;
  });
  el.innerHTML = svg + '</svg><div class="tip" hidden></div>';
  $("legend").innerHTML = all
    .map(
      (k) =>
        '<button data-key="' +
        k +
        '" class="' +
        (keys.includes(k) ? "" : "off") +
        '">' +
        dot(k) +
        names[k] +
        "</button>",
    )
    .join("");
  const tip = el.lastChild;
  el.onpointermove = el.onpointerdown = (e) => {
    let i = Math.max(
        0,
        Math.min(
          n - 1,
          Math.round(
            ((e.clientX - el.getBoundingClientRect().left - 60) / (w - 92)) *
              (n - 1),
          ),
        ),
      ),
      s = list[i];
    tip.innerHTML =
      (s.start ? "Gốc" : day(s.day)) +
      keys
        .map(
          (k) =>
            "<br>" + dot(k) + names[k] + " &nbsp; " + signed(val(s, k)) + "%",
        )
        .join("");
    tip.hidden = false;
    tip.style.left =
      Math.max(0, Math.min(w - tip.offsetWidth, x(i) + 10)) + "px";
  };
  el.onpointerleave = () => (tip.hidden = true);
}
