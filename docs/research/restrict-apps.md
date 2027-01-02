---
marp: true
theme: developer
size: A4-portrait
lang: ja
title: アプリの利用を制限する方法の調査
paginate: true
header: Tick Tank
footer: アプリの利用を制限する方法の調査
---

<!-- markdownlint-disable-file MD025 -->

# アプリの利用を制限する方法

3 つの候補があり、制限の方法が異なる

| API | 制限方法 | 反応 | 本人が外せるか |
| --- | --- | --- | --- |
| `UsageStatsManager` | 画面で覆う | 遅い | 権限を切れば外せる |
| `AccessibilityService` | ホームに戻す | 速い | 設定で切れば外せる |
| `DevicePolicyManager` | 起動を拒否 | 起動させない | 初期化が必要 |

## 参考

- [UsageStatsManager](https://developer.android.com/reference/android/app/usage/UsageStatsManager)
- [AccessibilityService](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)
- [DevicePolicyManager](https://developer.android.com/reference/android/app/admin/DevicePolicyManager)
- [制限付き設定について](https://support.google.com/android/answer/12623953)
- [Device Owner の設定手順](https://source.android.com/docs/devices/admin/testing-setup)
- [Android 17 の Advanced Protection](https://www.androidauthority.com/android-17-beta-2-advanced-protection-mode-accessibility-apps-3648860)

---

## `UsageStatsManager`

アプリの利用履歴を読む API

単体では制限できないため、オーバーレイと組み合わせる

![利用者が対象アプリをタップすると、OS がアプリを起動し、画面が表示されて利用できる状態になる。Tick Tank は 1 秒ごとに queryEvents() で OS に問い合わせ、対象アプリが前面に出た記録を受け取ってから、ブロック画面を重ねる](../images/restrict-usagestats.drawio.svg)

起動の通知は来ないので、確かめ続ける必要がある。検知が遅れ、電力も多く消費する

| メソッド | 取れるもの |
| --- | --- |
| `queryUsageStats()` | 期間ごとの合計利用時間 |
| `queryEvents()` | 前面に出た、裏に回ったなどの出来事 |

### 必要な権限

| 権限 | 用途 |
| --- | --- |
| `PACKAGE_USAGE_STATS` | 利用履歴を読む |
| `SYSTEM_ALERT_WINDOW` | ブロック画面を重ねる |

監視を続けるには、フォアグラウンドサービス（常に通知が出る）も必要

---

## `AccessibilityService`

画面の変化が OS から届く

利用者が設定でサービスを有効にして使う

![利用者が対象アプリをタップすると、OS がアプリを起動し、画面が一瞬表示される。同時に OS が Tick Tank に画面の変化を通知し、Tick Tank が performGlobalAction でホームに戻すよう OS に求め、ホーム画面が表示される](../images/restrict-accessibility.drawio.svg)

### 使うときの制約

| 条件 | 影響 |
| --- | --- |
| Google Play で配布する | 審査が厳しい（今回は対象外） |
| ブラウザなどから APK をインストール | 「制限付き設定を許可」が必要 |
| Android 17 の高度な保護機能 | 有効な端末では利用不可 |

### 実装例

```kotlin
class BlockerService : AccessibilityService() {
  private val blockedPackages = setOf("com.example.game")
  // 設定 XML で typeWindowStateChanged を登録する
  override fun onAccessibilityEvent(event: AccessibilityEvent) {
    if (event.packageName?.toString() in blockedPackages) {
      performGlobalAction(GLOBAL_ACTION_HOME)
    }
  }
  override fun onInterrupt() {}
}
```

---

## `DevicePolicyManager`

端末を管理する API

`setPackagesSuspended()` で一時停止にすると、OS が起動を拒否する

![Tick Tank が事前に setPackagesSuspended() で対象アプリを一時停止にしておく。利用者が対象アプリをタップしても、OS は起動せず、起動できないと表示する](../images/restrict-dpm.drawio.svg)

| 立場 | 制限の範囲 | 設定方法 |
| --- | --- | --- |
| Device Admin | 制限できない | 利用者が許可する |
| Profile Owner | 仕事用プロファイルの中だけ | プロファイルを作る |
| Device Owner | 端末全体 | adb などで設定する |

ホームアプリや電話アプリなど、制限できないアプリもある

### Device Owner にする

```bash
adb shell dpm set-device-owner <パッケージ名>/.<受信クラス名>
```

| 項目 | 内容 |
| --- | --- |
| 条件 | 端末にアカウントが 1 つもない |
| 設定後 | アカウントを追加し直せる |
| 外し方 | アプリが解除するか、端末を初期化する |

---

## Tick Tank での見立て

| 候補 | 向いている場合 |
| --- | --- |
| `DevicePolicyManager` | 確実に制限を掛けたい |
| `AccessibilityService` | 端末を初期化せずに始めたい |
| `UsageStatsManager` | 他の 2 つが利用できない |

どの方法を採用するかは ADR で決定する
