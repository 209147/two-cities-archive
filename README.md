# 雙城之下｜人物圖鑑

深藍黑與古金色的響應式人物圖鑑。正式站從空白資料庫開始；沒有舊資料匯入功能，不含任何原站人物資料或照片。

## 功能

- 唯讀網址：主頁 `https://你的-worker網址/`，所有知道網址的人可瀏覽。
- 編輯網址：主頁加上 `#edit`，不需要註冊帳號，但需要編輯密碼。
- 人物欄位：姓名、身分／職位、城市、家族、勢力、年齡、人素、人物介紹、人物關係。
- 移除創作者、作者篩選、篇章及篇章分區。
- 放大鏡展開關鍵字搜尋，依城市／家族／勢力分區。
- 最多 16 張一般照片，第一張為封面；另可加 2 張 GIF 或 PNG 格式的人素照片（不超過 100KB），固定在最後。支援多選、排序、移除、人物詳情及大圖瀏覽。
- 一般人物照片支援 JPG、PNG、WebP；1.08 MB 以內保留原始格式，大圖在瀏覽器縮至長邊最多 1600px 並壓縮，優先 WebP，必要時使用 PNG 或 JPEG 備援；原圖請自行保留。
- 權限由 Worker 伺服器檢查。登入成功後以 HttpOnly cookie 保存 8 小時的編輯工作階段，SameSite=Strict；密碼及工作階段密鑰存入 Cloudflare Secrets，密碼變更即使舊工作階段失效。
- 15 分鐘內同一來源的密碼嘗試有次數限制；上傳先暫存逐張處理，儲存人物時再批次提交。超過一天的未提交圖片會在下一次圖片上傳時清理。

## 架構與隱私

GitHub 只保存 `public/`、`src/`、`migrations/` 等網站程式與資料表結構，不保存「人物資料內容」，也不保存圖片、密碼或資料庫備份。
網站與 API 同源託管於 Cloudflare Workers，實際資料與照片存在私人 Cloudflare D1 資料庫。這樣可避免 GitHub Pages 跨網域編輯 cookie 問題。
D1 的私人資料庫不是公開資料庫網址，但是公開唯讀網站仍然會向知道網址的人提供人物內容，不能保證防止截圖、下載或爬取。已設置 noindex 等要求，不保證所有搜尋引擎遵守。

## 部署（一次性操作）

在 Windows 安裝 Node.js LTS（建議 Node 22 或更新版本），並註冊 Cloudflare 帳號。如果使用免費方案，先確認當前 Workers/D1 額度；大量圖片可能觸及限制。不要在未知情況下啟用付費方案。

1. 解壓縮專案，開啟該資料夾中的 PowerShell 或終端機。

2. 安裝部署工具並登入 Cloudflare：

   ```sh
   npm install
   npx wrangler login
   ```

3. 建立空白私人資料庫：

   ```sh
   npx wrangler d1 create two-cities-archive
   ```

   命令會輸出 database_id。若 CLI 詢問是否自動更新設定，確認綁定名稱仍是 DB；否則手動在 `wrangler.toml` 將 `REPLACE_WITH_D1_DATABASE_ID` 替換成輸出的資料庫 ID。ID 不是密碼。不要在其他地方填寫資料庫內容。

4. 建立資料表與部署網站：

   ```sh
   npx wrangler d1 migrations apply DB --remote
   npm run deploy
   ```

   請記下 CLI 顯示的實際 Workers URL。這時編輯功能尚未設定，會拒絕登入。

5. 設定編輯密碼（至少 8 字元，建議使用 12 字元以上且自己獨有的長密碼）：

   ```sh
   npx wrangler secret put EDIT_PASSWORD
   ```

   在提示中輸入密碼。不要把密碼放在程式碼、GitHub、聊天室或公開網址中。

6. 產生工作階段密鑰：

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   npx wrangler secret put SESSION_SECRET
   ```

   將第一行產生的隨機字串複製到第二個命令的提示。它和編輯密碼不同，也不應加入 GitHub。

7. 開啟實際 Workers URL，確認唯讀頁面顯示空白人物圖鑑，再開啟同網址加 `#edit`。輸入自己的密碼、建立一個測試人物並上傳兩張非敏感測試照片。關閉編輯頁後，使用無痕視窗開唯讀網址，確認只能瀏覽、不能直接修改。測試完成後刪除測試人物。

8. 若希望以 GitHub Pages 作為新版圖鑑的轉址入口：

   - 在確認新網站可以運作後，用 `github-pages-redirect.html` 取代原 GitHub Pages 的首頁 index.html，把其中的 `YOUR-WORKER-URL` 改成實際 Workers URL（包含 https://）。
   - 原網址即可轉址到新唯讀圖鑑，編輯連結則使用實際 Workers URL 加 `#edit`。也可以單獨分享新的唯讀網址。
   - 新專案使用 two-cities-archive 儲存庫，與舊專案完全分開。
   - 如果先前已把人物資料、照片或 JSON 提交到 GitHub，刪除目前檔案不代表歷史版本、快取、他人下載或 fork 一併被清除。重新輸入新版前，請另行決定是否整理剩餘歷史；不要在沒有備份和確認前執行破壞性操作。

## 本地測試（開發者選用）

```sh
npm test
```

後端測試使用 Node 的 SQLite 模擬 D1，測試唯讀拒絕寫入、密碼驗證、照片暫存與儲存、人素欄位、編輯、刪除與跨站請求拒絕。本機測試並不代表已成功部署至 Cloudflare；完成步驟 7 的實站測試後再輸入正式資料。

## 參考官方文件

- GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- Cloudflare Workers static assets: https://developers.cloudflare.com/workers/static-assets/get-started/
- D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- GitHub 歷史資料清理: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

## 高清原圖（R2）

在 Cloudflare 帳號啟用 R2，建立 Standard 儲存桶 `two-cities-archive-originals`（保持非公開），並部署 `wrangler.toml` 中的 `ORIGINALS` 綁定。新版 Wrangler 可自動建立儲存桶，但帳號仍需已啟用 R2。R2 有免費使用額度，超額可能收費。新人物、場景、CG、作品封面、徽章與地圖上傳保存原始 JPG、PNG 或 WebP 檔案（最多 30 MB），D1 保存對應識別碼及現有縮圖。舊照片維持原有顯示；只有成功保存 R2 原圖的照片使用高清下載。舊 Google Drive 授權端點已停用，原有檔案及資料庫記錄不會被自動刪除。

場景名錄的 640px 封面與 320px 小縮圖另存於 R2，編輯模式載入場景時逐步背景產生，並保留舊照片與原圖。縮圖尚未完成或 R2 讀取失敗時仍會使用既有顯示圖片。人素 GIF 與 PNG 均保存原始檔案，不轉碼。
