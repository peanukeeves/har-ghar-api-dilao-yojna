# Har Ghar सरकारी API Dilao Yojna

Tests the Sansad and PRS India data APIs four times a day, alerts you when one stops working, and shows the results on a dashboard. It runs on GitHub by itself and has no dependencies beyond Node.js 20 or later.

Latest results: [STATUS.md](STATUS.md), or the dashboard once it is turned on.

## Setup

1. **Dashboard:** open Settings > Pages and set Source to **GitHub Actions**. The address appears there after the next test.
2. **Alerts:** a failure opens a GitHub issue that mentions the repository owner, and GitHub emails it according to your notification settings. Nothing to set up.
3. **Test now:** Actions > Test the APIs > Run workflow. Tick **Also send a test alert** to check that alerts reach you.

## What a test does

Each API is called for real, and the answer must contain the expected records and fields. An error page or an empty list counts as a failure even if the site says "200 OK". A failure is tried twice more, after 20 and then 60 seconds, before the API is marked as not working.

You get one alert per site when an outage starts, another if the set of failing APIs changes, and one on recovery. If the testing machine itself is offline, the run fails and no API is blamed. If tests stop altogether, the dashboard says so after 13 hours.

## Add an API

Add an entry to `monitors.json`. The tests, alerts and dashboard pick it up.

```json
{
  "id": "my-api",
  "group": "sansad",
  "name": "Name on the dashboard",
  "url": "https://example.org/api/list",
  "expect": { "type": "json", "path": "records", "minItems": 1, "fields": ["title"] }
}
```

| `expect` setting | Meaning |
|---|---|
| `type` | `json` or `html` |
| `path` | Where the list is in the JSON, such as `records` or `0.items` |
| `minItems` | Fewest records, or fewest `pattern` matches |
| `fields` | Fields the first record must have |
| `contains` | Text that must appear in the answer |
| `pattern` | Regular expression to count in the page |

For a new site, add it to `groups` first. An entry can also set its own `headers`, `timeoutMs`, `slowMs` and `retryDelaysMs`. This file is public, so never put a key in it.

To show results from another tracker, add the address of its `status.json` to `site/feeds.json`. That site must allow cross-origin requests, as GitHub Pages does.

## More alert channels

Add any of these under Settings > Secrets and variables > Actions:

| Secret | Use |
|---|---|
| `ALERT_WEBHOOK_URL` | A Slack or Discord incoming webhook |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | A Telegram bot |
| `HEARTBEAT_URL` | Called after each run, so an outside service can warn you if the tracker stops |

## Run it elsewhere

```
npm run check    # test every API, save to data/
npm run alert    # send alerts, using the names above as environment variables
npm run build    # put the dashboard in dist/, for any static web host
npm run serve    # view it at http://localhost:8080
npm test         # test the tracker's own code
```

Schedule the first three with cron or Task Scheduler to run without GitHub.

## Data

- `data/status.json`: the latest result and about 30 days of history for each API. Other programs can read this.
- `data/history/YYYY-MM.jsonl`: every result ever recorded, one per line.
