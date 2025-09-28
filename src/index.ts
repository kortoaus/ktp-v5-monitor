import dotenv from "dotenv";
import { WebClient } from "@slack/web-api";

dotenv.config();

const slack = new WebClient(process.env.BOT_TOKEN);
const channelId = process.env.CHANNEL_ID;

function getChecklist() {
  const listStr = process.env.CHECKLIST;
  if (!listStr) {
    throw new Error("CHECKLIST is not set");
  }
  const list = listStr.split(",").filter((item) => item.trim() !== "");
  return list;
}

async function check(url: string) {
  const startTime = Date.now();
  try {
    const response = await fetch(`https://${url}/ok`, {
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.text();
    const responseTime = Date.now() - startTime;
    console.log(response.status);
    console.log(data);
    const isHealthy = response.status === 200 && data.toLowerCase() === "ok";

    return {
      url,
      status: response.status,
      isHealthy,
      responseTime,
      error: null,
    };
  } catch (error) {
    return {
      url,
      status: 0,
      isHealthy: false,
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

async function main() {
  if (!channelId) {
    throw new Error("CHANNEL_ID is not set");
  }

  const checklist = getChecklist();
  const results = await Promise.all(checklist.map(check));

  const healthyCount = results.filter((r) => r.isHealthy).length;
  const totalCount = results.length;
  const allHealthy = healthyCount === totalCount;

  const blocks = [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: allHealthy
          ? "✅ All Systems Operational"
          : "⚠️ Service Health Check",
        emoji: true,
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Status:* ${healthyCount}/${totalCount} services healthy\n*Timestamp:* <!date^${Math.floor(
          Date.now() / 1000
        )}^{date_num} {time_secs}|${new Date().toISOString()}>`,
      },
    },
    {
      type: "divider",
    },
  ];

  for (const result of results) {
    const emoji = result.isHealthy ? "✅" : "🔴";
    const statusText = result.isHealthy ? "Healthy" : "Down";

    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text:
          `${emoji} *${result.url}*\n` +
          `Status: \`${statusText}\` | HTTP ${result.status || "N/A"} | ${
            result.responseTime
          }ms` +
          (result.error ? `\n⚠️ Error: \`${result.error}\`` : ""),
      },
      accessory: {
        type: "button",
        text: {
          type: "plain_text",
          text: "View",
          emoji: true,
        },
        url: `https://${result.url}`,
        action_id: `view_${result.url}`,
      },
    } as any);
  }

  await slack.chat.postMessage({
    channel: channelId,
    text: `Health Check: ${healthyCount}/${totalCount} services healthy`,
    blocks: blocks as any,
  });
}

main();
