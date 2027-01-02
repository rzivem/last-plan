# Last Plan

Сейчас — шахматное ядро: партии против ботов с характерами, разбор партий, импорт с Chess.com.

Играть: https://rzivem.github.io/last-plan/

## Используется
- [chessground](https://github.com/lichess-org/chessground) — доска (GPL-3.0)
- [chess.js](https://github.com/jhlywa/chess.js) — правила (BSD-2-Clause)
- [Stockfish 19](https://stockfishchess.org/) — анализ (GPL-3.0), загружается с unpkg
- [Maia-3](https://www.maiachess.com/) — «человеческий» бот, загружается с jsDelivr
- [ONNX Runtime Web](https://onnxruntime.ai/) (MIT)

Код распространяется по лицензии GPL-3.0 (см. LICENSE).

## Проверки и выпуск

`node scripts/test.mjs` — все локальные тесты Node. [Реестр поставки и контроль выпуска](docs/release-registry.md).
