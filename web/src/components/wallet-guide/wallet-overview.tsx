import { walletModels } from "@/content/wallet-guide";
import type { Locale } from "@/i18n/routing";

const copy = {
  ko: {
    title: "하드웨어 지갑 체험 안내",
    definition: "하드웨어 지갑은 비트코인을 보낼 때 필요한 개인 키를 인터넷과 분리된 별도 기기에 보관하고, 그 기기 안에서 거래에 서명하는 지갑입니다",
    place: "비트코인 센터 서울에 입장하면 언제든 아래 지갑으로 테스트 비트코인을 주고받을 수 있습니다",
    models: "체험할 수 있는 지갑",
    vault: " (휴대폰에 설치하는 서명 앱)",
    steps: "체험 순서",
    order: [
      "지갑에 테스트용 니모닉(지갑을 되살릴 때 쓰는 단어 목록)을 준비합니다",
      "휴대폰의 코코넛 월렛 학습용 앱에 지갑의 주소 정보만 보기 전용으로 연결합니다",
      "앱에서 테스트 비트코인을 보낼 거래를 만듭니다",
      "지갑으로 앱의 QR 코드를 읽고 거래에 서명합니다",
      "앱으로 서명된 QR 코드를 읽어 거래를 네트워크에 보냅니다",
    ],
  },
  en: {
    title: "About the hardware wallet demo",
    definition: "A hardware wallet keeps the private key needed to spend bitcoin on a separate device away from the internet, and signs transactions on that device",
    place: "After admission to Bitcoin Center Seoul, you can send and receive test bitcoin with any of these wallets at any time",
    models: "Wallets you can try",
    vault: " (a signing app installed on a phone)",
    steps: "How the demo works",
    order: [
      "Prepare a test mnemonic, the word list that restores a wallet",
      "Connect only the wallet's address information to Coconut Wallet Learning Edition on your phone, as a watch-only wallet",
      "Create a transaction in the app to send test bitcoin",
      "Scan the app's QR code with the wallet and sign the transaction",
      "Scan the signed QR code with the app and broadcast the transaction",
    ],
  },
} as const;

/** The guide above shows one step at a time, so the whole demo is also described in plain HTML. */
export function WalletOverview({ locale }: { readonly locale: Locale }) {
  const t = copy[locale];
  return (
    <section className="wallet-overview" aria-labelledby="wallet-overview-title">
      <h2 id="wallet-overview-title">{t.title}</h2>
      <p>{t.definition}</p>
      <p>{t.place}</p>
      <div className="wallet-overview-lists">
        <div>
          <h3>{t.models}</h3>
          <ul>{walletModels.map((model) => <li key={model}>{model}{model === "Coconut Vault" && t.vault}</li>)}</ul>
        </div>
        <div>
          <h3>{t.steps}</h3>
          <ol>{t.order.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>
      </div>
    </section>
  );
}
