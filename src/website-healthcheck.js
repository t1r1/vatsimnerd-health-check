#!/usr/bin/env node

const { chromium } = require("playwright");

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function sendTelegramMessage({ token, chatId, message }) {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Telegram API request failed (${response.status}): ${body}`);
  }
}

async function checkSite({
  url,
  username,
  password,
  happyButtonSelector,
  timeoutMs,
  browserHeadless,
}) {
  const browser = await chromium.launch({ headless: browserHeadless });
  const context = await browser.newContext({
    httpCredentials: { username, password },
  });

  const page = await context.newPage();
  const startedAt = Date.now();

  try {
    await page.goto(url, {
      waitUntil: "networkidle",
      timeout: timeoutMs,
    });

    await page.waitForSelector(happyButtonSelector, { timeout: timeoutMs });
    await page.click(happyButtonSelector, { timeout: timeoutMs });

    return {
      ok: true,
      elapsedMs: Date.now() - startedAt,
      finalUrl: page.url(),
    };
  } catch (error) {
    return {
      ok: false,
      elapsedMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      finalUrl: page.url(),
    };
  } finally {
    await context.close();
    await browser.close();
  }
}

async function main() {
  const config = {
    url: requireEnv("MONITOR_URL"),
    username: requireEnv("MONITOR_BASIC_AUTH_USER"),
    password: requireEnv("MONITOR_BASIC_AUTH_PASS"),
    happyButtonSelector: process.env.MONITOR_HAPPY_SELECTOR || "#happy",
    timeoutMs: Number(process.env.MONITOR_TIMEOUT_MS || "30000"),
    browserHeadless: process.env.MONITOR_HEADLESS !== "false",
    monitorName: process.env.MONITOR_NAME || "website-monitor",
    telegramToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    telegramChatId: requireEnv("TELEGRAM_CHAT_ID"),
  };

  const result = await checkSite(config);
  const state = result.ok ? "UP" : "DOWN";
  const icon = result.ok ? "✅" : "🚨";

  const messageParts = [
    `${icon} <b>${config.monitorName}</b> is <b>${state}</b>`,
    `Time: <code>${new Date().toISOString()}</code>`,
    `URL: <code>${config.url}</code>`,
    `Elapsed: <code>${result.elapsedMs}ms</code>`,
  ];

  if (result.finalUrl) messageParts.push(`Final URL: <code>${result.finalUrl}</code>`);
  if (!result.ok) messageParts.push(`Error: <code>${result.error || "Unknown error"}</code>`);

  await sendTelegramMessage({
    token: config.telegramToken,
    chatId: config.telegramChatId,
    message: messageParts.join("\n"),
  });

  if (!result.ok) {
    process.exitCode = 1;
  }
}

main().catch(async (error) => {
  const fallback = error instanceof Error ? error.message : String(error);
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (token && chatId) {
    try {
      await sendTelegramMessage({
        token,
        chatId,
        message: `🚨 <b>Monitor script failure</b>\nError: <code>${fallback}</code>`,
      });
    } catch {
      // Keep original failure as primary signal.
    }
  }

  console.error("Monitor execution failed:", fallback);
  process.exitCode = 1;
});
