import type { Locale } from "@/i18n/routing";
import { centerContent } from "./center";
import { walletModels } from "./wallet-guide";

type Answer = { readonly question: string; readonly answer: string };

const wallets = walletModels.join(", ");

// Shown below the address and hours. The first three questions live in centerContent.visit.firstVisit.
export const visitFaq: Readonly<Record<Locale, readonly Answer[]>> = {
  ko: [
    { question: "비트코인 센터 서울은 어떤 곳인가요?", answer: "코코넛 월렛을 만드는 논스랩이 2025년 10월 서울 마포구에 연 비트코인 문화 공간으로, 강의와 밋업이 열리고 도서와 작품, 하드웨어 지갑 체험존이 있습니다" },
    { question: "비트코인을 잘 몰라도 괜찮나요?", answer: "처음 오시는 분도 환영하며, 비트코인 입문 강의가 열리고 지갑 체험존에는 순서대로 따라 하는 안내가 있습니다" },
    { question: "3,000 sats는 얼마인가요?", answer: "sats(사토시)는 비트코인의 가장 작은 단위로 1비트코인이 1억 sats이며, 3,000 sats는 0.00003비트코인입니다" },
    { question: "어떤 지갑을 써 볼 수 있나요?", answer: `${wallets}를 테스트 비트코인으로 써 볼 수 있습니다` },
    { question: "공휴일에도 문을 여나요?", answer: "법정 공휴일에는 쉬고, 그 밖의 휴무일은 공지사항에서 알립니다" },
    { question: "밋업이나 대관 중에도 방문할 수 있나요?", answer: "대관 중에는 공간을 이용할 수 없으며, 일반 방문은 밋업 시간도 피해 주세요" },
  ],
  en: [
    { question: "What is Bitcoin Center Seoul?", answer: "A Bitcoin community space in Mapo, Seoul, opened in October 2025 by Nonce Lab, the maker of Coconut Wallet, with classes, meetups, books, art and a hardware wallet demo area" },
    { question: "Is it suitable for beginners?", answer: "First-time visitors are welcome, introductory classes are held here, and the wallet demo area has step-by-step instructions" },
    { question: "How much is 3,000 sats?", answer: "A sat (satoshi) is the smallest unit of bitcoin, one bitcoin is 100 million sats, and 3,000 sats is 0.00003 bitcoin" },
    { question: "Which wallets can I try?", answer: `${wallets}, all with test bitcoin` },
    { question: "Is it open on public holidays?", answer: "The center closes on Korean public holidays, and other closing days are announced in the notices" },
    { question: "Can I visit during a meetup or a private rental?", answer: "The space is unavailable during private rentals, and regular visits are best made outside meetup hours" },
  ],
};

/** Every question answered on the visit page, in reading order. */
export function visitAnswers(locale: Locale): readonly Answer[] {
  return [...centerContent[locale].visit.firstVisit, ...visitFaq[locale]];
}
