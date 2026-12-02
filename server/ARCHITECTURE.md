# サーバーの構成（オニオンアーキテクチャ）

このサーバーは「オニオンアーキテクチャ」で 書いています。
大事な ルール（業務の きまり）を 真ん中に おきます。
データベースや メールなど、変わりやすい ものは 外側に おきます。

## いちばん大事な ルール

**import は「外側 → 内側」の 向きだけ です。**

内側の コードは、外側の ことを 知りません。
たとえば `domain/` や `services/` で `mysql2` や `express` を import しては いけません。

```
外側   controllers/  routes/  middleware/   （HTTP の 入口）
       infrastructure/                      （MySQL・ファイル・メール・Google）
        ↓ import してよい
中     services/                            （「求人を 作る」などの 手順）
        ↓ import してよい
内側   domain/                              （業務の ルール・型・エラー・port）
```

## フォルダと 書くもの

| フォルダ | 書くもの | 書かないもの |
|---|---|---|
| `domain/` | 業務の ルール、型、エラー、port（interface） | SQL、fs、express、メール |
| `domain/ports/` | 外側に お願いする 仕事の interface（例：`jobRepository`） | 実際の SQL |
| `services/` | 手順（チェック → 保存 → メール など） | SQL、fs、express |
| `infrastructure/mysql/` | SQL と、DB の 行を 型に 変える 処理 | 業務の ルール |
| `infrastructure/files/` | ファイルの 保存・削除・ZIP | 業務の ルール |
| `infrastructure/wire/` | port に 実際の 実装を つなぐ | ほかの 処理 |
| `controllers/` | `req` を 読む → service を 呼ぶ → レスポンスを 返す | SQL、業務の ルール |
| `container.ts` | 起動の ときに すべての port を つなぐ | ほかの 処理 |

## port の 使い方

service は、データベースを 直接 さわりません。port を 通して お願いします。

```ts
// services/xxxService.ts
import { jobRepository } from "../domain/ports/jobRepository.js";

const job = await jobRepository.get().findJobPost({ jobId });
```

実際の SQL は `infrastructure/mysql/jobRepository.ts` に あります。
`infrastructure/wire/jobs.ts` が、起動の ときに これを つなぎます。

## エラー

service では、HTTP の ステータス番号を 使いません。
`domain/errors.ts` の エラーを 使います。

| エラー | 意味 | HTTP |
|---|---|---|
| `InvalidInputError` | 入力が まちがっている | 400 |
| `ForbiddenError` | この 操作は できない | 403 |
| `NotFoundError` | 見つからない | 404 |
| `ConflictError` | 今の データと ぶつかる | 409 |

ステータス番号に 変えるのは `controllers/errorResponse.ts` です。

## 新しい 機能を 足す 手順

1. ルールが あれば `domain/` に 書く。
2. DB が 必要なら、`domain/ports/` の interface に メソッドを 足す。
3. `infrastructure/mysql/` に その SQL を 書く。
4. `services/` に 手順を 書く。
5. `controllers/` から service を 呼ぶ。

## そのほかの きまり

- 引数が 2つ 以上の 関数は、オブジェクト 1つで 受け取る。例：`updateJob({ id, data })`
- 意味の わからない 数字は 定数に する。名前は 大文字の スネークケース。例：`MAX_ADD_DAYS`
- `scripts/` の import スクリプトは 1回だけ 使う 道具 なので、`pool` を 直接 使って よい。
