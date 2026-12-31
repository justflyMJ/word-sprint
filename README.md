# Word Sprint｜英語單字挑戰

每週英文單字測驗、自由練習、個人成績與每週排行榜。GitHub Pages 提供網站，Google Apps Script 將紀錄存入指定的 Google 試算表。

## 部署到 GitHub Pages 與 Google 試算表

1. 在指定試算表開啟「擴充功能 → Apps Script」。
2. 將 apps-script/Code.gs 的內容貼入編輯器並儲存。程式已包含精選題庫。
3. 在編輯器選擇 setup 並執行，依 Google 畫面授權。這會建立 WordSprint_Students、WordSprint_Sessions、WordSprint_Results 三個分頁，並記住該試算表。
4. 選擇「部署 → 新增部署作業 → 網頁應用程式」。執行身分選擇自己，存取權選擇任何人（若學校或組織政策不允許，請洽管理員）。部署後複製結尾為 /exec 的網址。
5. 將網址填入 public/config.js 的 scriptUrl，提交到 GitHub。
6. 在 GitHub 倉庫 Settings → Pages → Build and deployment 將 Source 設為 GitHub Actions。推送 main 後，Publish Word Sprint 工作流程會發布 public 資料夾。網址通常為 https://帳號.github.io/倉庫名稱/，以 Pages 設定顯示的網址為準。

修改 Apps Script 後，請在部署管理中建立新版本。修改 words.json 後執行 node build-apps-script.js，將新 Code.gs 更新到 Apps Script。

## 使用方式

- 學生使用暱稱和班級建立身分。瀏覽器保存復原碼，可在其他裝置登入。復原碼應視為密碼保管。
- 每週一依台灣時間更新 10 題挑戰，每題 10 分。同一週使用相同單字，選項順序隨機。
- 排行榜採每位學生本週最佳分數，同分時以作答時間較短者優先。
- 自由練習每次 5 題，成績列入個人紀錄。
- 尚無成績時顯示標示為示範的排行榜。

## 題庫

words.json 為參考教育部國中小基本英語字彙的精選題庫，包含 163 個不重複單字。尚未完整匯入或逐字核對 1200 字。參考資料：[教育部國中小基本英語字彙 1200 字（學校公開版本）](https://www.ycps.hc.edu.tw/uploads/1750914105906VJJkfmZS.pdf)。

## 個資與試用範圍

請將試算表設為「限制存取」，僅授權教師或管理者。學生透過網站作答，不需要試算表權限。排行榜公開顯示填寫的暱稱與班級，請避免填寫真實姓名。Apps Script 網頁應用程式允許匿名呼叫並以擁有者身分寫入，適合小規模課堂試用。此版本尚無校方帳號驗證、教師審核與完整防作弊或速率限制。請定期備份並依校方規範管理資料。切勿將試算表 ID、學生資料或復原碼提交至公開倉庫。

## 本機開發

使用 Node.js 22.13 或更新版本。

```powershell
node server.js
node --test server.test.js
```

開啟 http://localhost:3000 。本機版本使用 SQLite，資料存於 data/word-sprint.sqlite。未設定 scriptUrl 時，GitHub Pages 會提示尚未連接試算表。

## 其他部署

專案保留 Cloudflare Worker 與 D1 版本，供需要時另行設定。
