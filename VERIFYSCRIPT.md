# VerifyScript contracts

The JSDoc comments with `@requires` and `@ensures` in `src` are contracts. [VerifyScript](https://www.npmjs.com/package/verifyscript) proves them for every allowed input.

```sh
npm ci
npm run verify
```

The check verifies 138 functions.

The contracts cover a part of the application: geodesy and vectors, share links, camera zoom, icon motion, the cockpit and orbit calculations, the ADS-B decoder, satellite passes, areas, units, rail timetables, transit feeds and the fire feed. `verify.config.js` lists the files. The other parts of the application have no contracts.

Some of these functions are calculations that this branch moves out of a larger function. The larger function calls them, so the behavior is the same.

`src/verifyscript.test.mjs` tests properties of these modules with the generated inputs of VerifyScript. It runs with `npm run test`.
