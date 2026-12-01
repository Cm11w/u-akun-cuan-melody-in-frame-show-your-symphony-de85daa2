# Melody in Frame: Show Your SYMPHONY Prelude Notes

[![make.fun](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![rank](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/Cm11w/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/rank.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![reward](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/Cm11w/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/reward.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)

Entry for the make.fun bounty
[Melody in Frame: Show Your SYMPHONY Prelude Notes](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2).

`main.ts` (Node 22, standard library only, no network) renders one
1024×1024 PNG to `/output/entry.png`: the entrant's personal SYMPHONY
Prelude eight-note melody — G5 · A5 · G4 · E5 · E4 · D5 · C4 · C4 —
drawn on a framed treble staff with correct note placement, stems,
eighth-note flags and ledger lines, each note numbered and named, the
rhythm (1 · 1 · 1 · ½ · ½ · ½ · 1 · 1 beats) spelled out, and the
Melody No. (Prelude Pass number) in its own plaque.

The notes are the wallet's own melody under SYMPHONY's public
derivation recipe (keccak-256 of the wallet address bytes mapped onto
the C-major pentatonic two-octave scale). The renderer is fully
deterministic — a supersampled software rasterizer with a built-in
stroke font and a hand-written PNG encoder — so two runs produce
byte-identical output in well under a second.

## Run

```sh
node main.ts            # writes /output/entry.png
node main.ts out.png    # writes to a chosen path
```

## License

MIT — see `LICENSE`.
