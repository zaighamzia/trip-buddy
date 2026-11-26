# Trip Buddy

Plan a trip, then travel with it.

Trip Buddy is an installable web app (PWA) with two parts:

- **Plan**: answer a few questions and it builds the whole trip: a day-by-day plan, places to go, bookings to make, a budget, a packing list for everyone, a checklist with dates, shopping lists and a documents wallet.
- **Buddy**: what you use on the trip. Today's plan, tonight's stay, the next flight, money with group splitting, tickets and documents, and a chat with Claude. It works with no internet once opened.

Everything is saved on your own device. Share a trip with friends by sending the trip file from the trip menu; they open Trip Buddy and tap Import.

The Claude chat is optional and uses your own Anthropic API key, added in Settings. The key stays on your device and is sent only to Anthropic.

## Develop

```
npm install
npm run dev       # local server
npm run build     # production build in dist/
npm test          # end-to-end tests (needs Playwright)
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.
