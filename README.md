<div align="center">

# ⚡ JetContext

### Give your CSV a chat window.

Upload a dataset, explore its columns, and ask questions in plain English.  
JetContext can run calculations against the file and stream the answer back into chat.

**[Open JetContext](https://jetcontext.vercel.app/)**　·　**[🖥️ Frontend](./frontend/)**　·　**[⚙️ Backend](./backend/)**　·　**[Local setup](#local-setup)**

</div>

---

## The problem · What if the answer is on row 1,000,000?

Imagine a million refund records. The first 999,999 put headphones in the lead. The last row is a bulk return of monitors worth $3,000. Suddenly, monitors take the top spot.

Ask a language model to read the entire CSV and you can run out of context or spend a fortune sending the same rows with every question. Give it a sample and it can miss the one transaction that flips the answer.

**Can a chat app account for every row without squeezing every row into a prompt?**

JetContext tackles that problem by splitting the work. A language model translates the question into SQL. DuckDB runs the calculation over the dataset. The model can then explain a result small enough to fit in a single line.

## Two questions. Two different winners.

Take a smaller example. A warehouse team uploads `returns.csv` with one row per returned order and wants to know which product to investigate first.

> **You**　Which product had the most returns?

> **JetContext**　Headphones, with 48 returns.

> **You**　Which product cost us the most in total refunds?

```text
TOTAL REFUNDS                                     USD

Monitors       ████████████████████████        $4,800
Headphones     ████████████                    $2,400
Keyboards      ██████                          $1,200
```

**Monitors cost twice as much in refunds as headphones.** Counting rows and summing refund amounts give the team two different priorities.

*Illustrative data and chat. The bars visualize the example totals.*

## Under the hood · From English to execution

On upload, Polars profiles the CSV. The **Data Passport** shows you the column types, ranges and averages. The backend uses that same profile, along with sample values, to help the model write a query against the actual columns.

For the second question, the generated SQL might look like this.

```sql
SELECT product, SUM(refund_amount) AS total_refunds
FROM dataset
GROUP BY product
ORDER BY total_refunds DESC
LIMIT 1;
```

**The trick is where the limit goes.** DuckDB sums the refunds for each product before picking the winner. Applying a limit to the input rows first could change the winner. Here, a million input rows can produce just one result row.

## Why this gets interesting fast

That single chat box hides several computer science problems. Each one can change what the user sees.

| Challenge | How JetContext tackles it |
| --- | --- |
| **Language → code** | The [SQL generator](./backend/app/services/compute_service.py) has to distinguish “most returns” from “most money refunded.” Both `COUNT(*)` and `SUM(refund_amount)` are valid SQL. Only one answers the second question. |
| **Data processing** | [Polars](./backend/app/services/profiling_service.py) builds a reusable profile. [DuckDB](./backend/app/services/csv_service.py) can query the CSV directly, so a user can explore a new file without setting up database tables by hand. |
| **Information retrieval** | If the generated query fails, the [prompt builder](./backend/app/services/ai_optimization_service.py) can draw on search matches, aggregates and selected rows. It has to decide which evidence fits the available token budget. |
| **Latency** | The [query endpoint](./backend/app/api/query.py) checks for a cached answer before doing fresh work. On a cache miss, FastAPI streams the explanation to the [chat window](./frontend/src/components/ChatWindow.tsx) over Server-Sent Events as the model writes it. |

The hardest bug to catch is **a query that runs perfectly and answers the wrong question**. SQL checks can reject disallowed operations, but they can't tell whether “most” means orders, units or dollars. And if the system falls back to sampled rows, the millionth-row problem comes right back. That's why the distinction between a computed total and an inference from a sample matters.

## Try a three-row CSV

After signing in, connect your own key in **AI settings** and select a chat model. OpenAI, Groq, Gemini and DeepSeek are supported. You can inspect a CSV without a key. Chat sends your question and selected data to the provider, which may charge your account.

Save this as `returns.csv` and [upload it](https://jetcontext.vercel.app/dashboard).

```csv
product,refund_amount
Headphones,30
Headphones,45
Monitors,120
```

Ask **Which product has the highest total refund?** You should get **Monitors ($120)**. Now ask **Which has the most returns?** You should get **Headphones (2)**.

## Explore the repo

| Where to go | What lives there | Setup & deployment |
| --- | --- | --- |
| [**Frontend →**](./frontend/) | React, TypeScript and Vite power the upload screen, dataset dashboard, Data Passport and chat. | [Frontend README](./frontend/README.md) |
| [**Backend →**](./backend/) | Python and FastAPI handle uploads, profiling, DuckDB queries, caching and response streaming. | [Backend README](./backend/README.md) |

## Local setup

Start with the [backend guide](./backend/README.md) in `backend/`. Once the API is running on `http://localhost:8000`, open a second terminal in `frontend/` and follow the [frontend guide](./frontend/README.md). Open [localhost:5173](http://localhost:5173) to upload your first CSV.
