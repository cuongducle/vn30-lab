export function stats(rows, capital) {
  let peak = capital,
    drawdown = 0,
    cost = 0,
    active = 0,
    wins = 0,
    prev = capital;
  const returns = [];
  for (const b of rows) {
    peak = Math.max(peak, b.nav);
    drawdown = Math.min(drawdown, b.nav / peak - 1);
    cost += b.fill_cost + b.roll_cost + b.other_cost;
    if (b.contracts) {
      active++;
      wins += Number(b.nav > prev);
    }
    returns.push(b.nav / prev - 1);
    prev = b.nav;
  }
  returns.shift();
  const n = returns.length,
    mean = returns.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(
    returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1),
  );
  return {
    drawdown,
    cost,
    active,
    wins,
    sharpe: n >= 3 && sd ? (mean / sd) * Math.sqrt(252) : null,
  };
}
