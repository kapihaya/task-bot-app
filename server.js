// server.js
const express = require('express');
const { PrismaClient } = require('@prisma/client');

const app = express();
const prisma = new PrismaClient(); // 5系なら空っぽで .env を自動で読み込みます

app.use(express.json());

// ExpressにPugを使う設定を教える
app.set('view engine', 'pug');
app.set('views', './views');

// トップページにアクセスされたら、Pugの画面を表示する
app.get('/', (req, res) => {
  res.render('index'); 
});

// サーバーが動いているかチェックするルート
app.get('/', (req, res) => {
  res.send('タスク管理アプリのサーバーが起動しています！');
});

// 未完了のタスク一覧を古い順に取得する
app.get('/tasks', async (req, res) => {
  try {
    const tasks = await prisma.task.findMany({
      where: { isCompleted: false },
      orderBy: { createdAt: 'asc' }
    });
    res.json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'タスクの取得に失敗しました' });
  }
});

// 新しいタスクをデータベースに保存する
app.post('/tasks', async (req, res) => {
  const { title, category } = req.body;
  try {
    const newTask = await prisma.task.create({
      data: {
        title: title,
        category: category
      }
    });
    res.json(newTask);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'タスクの追加に失敗しました' });
  }
});

// 指定されたタスクを「完了」にする
app.patch('/tasks/:id/complete', async (req, res) => {
  const taskId = parseInt(req.params.id);

  try {
    const updatedTask = await prisma.task.update({
      where: { id: taskId },
      data: { isCompleted: true } 
    });
    res.json(updatedTask);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'タスクの完了処理に失敗しました' });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`サーバーが起動しました！ URL: http://localhost:${PORT}`);
});


const cron = require('node-cron');

// Slackにメッセージを送信する共通の関数
async function sendSlackNotification(message) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) {
    console.error("SlackのWebhook URLが設定されていません。");
    return;
  }

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message })
    });
    console.log("Slackへ通知を送信しました！");
  } catch (error) {
    console.error("Slackへの通知送信に失敗しました:", error);
  }
}

// 💡 データベースから未完了タスクを取得して、Slack用の文章を組み立てる関数
async function notifyUncompletedTasks() {
  try {
    // データベースから未完了タスクをすべて取得
    const uncompletedTasks = await prisma.task.findMany({
      where: { isCompleted: false },
      orderBy: { createdAt: 'asc' }
    });

    // タスクがなければ「タスクはありません」と通知する
    if (uncompletedTasks.length === 0) {
      await sendSlackNotification("🎉 現在、未完了のタスクはありません！");
      return;
    }

    // Slackに送るメッセージの文章を組み立てる
    let message = `☀️ *【朝のタスク通知】*\n現在の未完了タスクは *${uncompletedTasks.length}件* です。今日も一歩ずつ進めましょう！\n\n`;
    
    uncompletedTasks.forEach((task, index) => {
      message += `${index + 1}. *[${task.category}]* ${task.title}\n`;
    });

    // Slackへ送信
    await sendSlackNotification(message);

  } catch (error) {
    console.error("タスク集計中にエラーが発生しました:", error);
  }
}

// 定期実行の設定（cronスケジュール）
cron.schedule('0 9 * * *', () => {
  console.log('定期タスク通知を実行します...');
  notifyUncompletedTasks();
});