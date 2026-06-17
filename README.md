# HashImage

透過 SHA-256 雜湊值生成唯一的 GitHub 風格 Identicon 頭像。

輸入任何文字 → SHA-256 → 顏色與 5×5 對稱格點 → 獨一無二的圖片。相同的輸入永遠產生相同的圖片。

## 專案結構

```
HashImage/
├── index.html                  # 瀏覽器即時預覽（Square / Triangle 雙模式）
├── github-random-image.js      # 純 JS 函式庫，零依賴，回傳 Base64 PNG
├── github-random-image/        # .NET 主控台應用程式原始碼
│   └── Program.cs
└── publish/
    └── github-random-image.exe # 已編譯的獨立執行檔
```

## 使用方式

### 1. 瀏覽器即時預覽（index.html）

直接雙擊 `index.html` 在瀏覽器中開啟，輸入文字即時生成。

功能：
- 即時輸入即時產生
- Random 按鈕隨機生成
- Square / Triangle 雙模式切換

### 2. JS 函式庫（github-random-image.js）

零依賴，可在瀏覽器或 Node.js 18+ 中使用。

```js
const dataUrl = await githubIdenticonBase64('hello');
// → "data:image/png;base64,iVBORw0KGgo..."

// 直接設為圖片
document.getElementById('avatar').src = dataUrl;
```

### 3. 命令列工具（github-random-image.exe）

```
github-random-image.exe <text> <output-path> [--triangle]

Examples:
  github-random-image.exe hello avatar.png
  github-random-image.exe "my name" D:\pics\out.png
  github-random-image.exe hello avatar.png --triangle
  github-random-image.exe hello avatar.png -t
```

參數說明：
| 參數 | 說明 |
|------|------|
| `<text>` | 輸入字串，用來生成頭像 |
| `<output-path>` | 輸出 PNG 檔案路徑 |
| `--triangle`, `-t` | 啟用三角模式（預設為方形） |

無參數時自動顯示完整幫助訊息。

## 技術細節

### 演算法流程

```
輸入文字 → SHA-256 → 32 bytes
  ├─ bits 0-11  (12 bits) → 色相 Hue (0-360°)
  ├─ bits 12-19 (8 bits)  → 飽和度 Saturation (45-65%)
  ├─ bits 20-27 (8 bits)  → 明度 Lightness (55-75%)
  └─ bits 40+   (15/30 bits) → 5×3 格點（左右鏡像對稱）
```

### 圖像規格

| 項目 | 規格 |
|------|------|
| 畫布 | 420 × 420 px |
| 網格 | 5 × 5 |
| 格子 | 70 × 70 px |
| 邊距 | 35 px |
| 背景色 | rgb(240, 240, 240) |
| 對稱 | 左右鏡像（col 0↔4, 1↔3, 2 為中軸） |

### Square vs Triangle 模式

**Square（方形）**：每個格子 1 bit，0=空白，1=填滿方塊
**Triangle（三角形）**：每個格子 2 bits，共 4 種狀態：
- 00 → 空白
- 01 → 填滿方塊
- 10 → 右下三角形
- 11 → 左下三角形

### 為什麼不可逆？

1. SHA-256 是密碼學單向函數，無法從 hash 反推原始輸入
2. 圖片只使用了 hash 中的 47~62 bits，其餘 bits 被丟棄，不同的 hash 可能產生相同的圖片

## 建置指南

### .NET 執行檔

```bash
# 還原與建置
dotnet build -c Release

# 發佈為單一執行檔
dotnet publish -c Release -r win-x64 --self-contained -p:PublishSingleFile=true
```

依賴：.NET 10 SDK + SkiaSharp 3.119.0

## 授權

MIT
