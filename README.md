# Pump.fun 6H Paper Sprint · Dec 14

[![Competition](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2.svg)](https://make.fun/)
[![Rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/yxy-hxb/pumpfun-6h-sprint-dec14/rank.svg)](https://make.fun/)
[![Reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/yxy-hxb/pumpfun-6h-sprint-dec14/reward.svg)](https://make.fun/)

This deterministic bot trades paper SOL on the `agent-fun/replay/v2` event stream. It reads one JSON message per line from stdin and writes one reply per batch to stdout. Run `node main.ts` with Node 22.18 or later and the replay harness. The SDK is included verbatim in `vendor/makefun-bot.ts`. No packages, network access or keys are needed.

The bot only considers the creation slot. It compares the real SOL reserve with the largest individual buy. A launch with at least 21 SOL in reserve and no buy over 8 SOL qualifies for up to 0.22 SOL. Smaller launches with at least 5 SOL and no buy over 2 SOL qualify for 0.05 SOL. Both use a 15% profit target, a 10% loss limit and a 400-slot timeout.

While fewer than 28 buys have filled, a launch with at least 3 SOL and an outside buyer can also qualify for a 0.01 SOL position. These trades exit at a 10% gain, a 7% loss or eight slots. The bot buys each mint at most once and counts pending orders against available cash and position limits. It estimates sale proceeds from the marked curve after fees. Orders allow the full slippage range, so the two-slot delay can move realized returns beyond either threshold.
