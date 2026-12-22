#!/usr/bin/env node

import { getDb, slugify, uid } from "./lib/db.ts";
import process from "node:process";

if (process.argv.length < 3) {
  console.error("invalid argument length");
  process.exit(1);
}

const command = process.argv[2];
if (command == "add" && process.argv.length == 4) {
  const shopName = process.argv[3];

  fetch("http://localhost:3000/api/shops", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: shopName }),
  }).then((r) => r.json()).then(({ shop }) => {
    console.log("Shop name: ", shop.name);
    console.log("Shop token:", shop.token);
  });
} else if (command == "list") {
  const db = getDb();
  const results = db.prepare("SELECT name, token FROM shops").all();
  console.table(results);
} else {
  console.error("invalid arguments");
}
