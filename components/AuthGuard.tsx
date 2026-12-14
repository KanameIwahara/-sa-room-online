"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

// ログインしていなくても開けるページ
const PUBLIC_PATHS = ["/login"];

// ログイン状態と今のページから、どこへ移動させるかを決める
// 移動しなくてよいときは null を返す
function getRedirectPath(
  isLoggedIn: boolean,
  isPublicPage: boolean,
  isCompletePage: boolean,
): string | null {
  // ログインしていないのに、ログインが必要なページを開いた → ログイン画面へ
  if (!isLoggedIn && !isPublicPage) return "/login";

  // ログイン済みなのにログイン画面を開いた → 質問一覧へ
  // ただし本登録画面は、メールのリンクでログイン状態になった直後に開くので移動させない
  if (isLoggedIn && isPublicPage && !isCompletePage) return "/questions";

  return null;
}

// 全ページを包んで、ログイン状態に応じてページを見せるか移動させるかを決める部品
// （app/layout.tsx で使っている）
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ページを見せてよいと確認できたら true
  const [authorized, setAuthorized] = useState(false);

  const isPublicPage = PUBLIC_PATHS.includes(pathname);
  const isCompletePage =
    pathname === "/login" && searchParams.get("mode") === "complete";

  useEffect(() => {
    // 画面を離れたあとに結果が返ってきても何もしないための目印
    let isMounted = true;

    const checkAccess = (isLoggedIn: boolean) => {
      if (!isMounted) return;

      const redirectPath = getRedirectPath(
        isLoggedIn,
        isPublicPage,
        isCompletePage,
      );

      if (redirectPath) {
        setAuthorized(false);
        router.replace(redirectPath);
      } else {
        setAuthorized(true);
      }
    };

    // 1. 今ログインしているかを確認する（失敗したら未ログインとして扱う）
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => checkAccess(!!session))
      .catch((err) => {
        console.error("認証チェックエラー:", err);
        checkAccess(false);
      });

    // 2. ログイン・ログアウトなど、ログイン状態が変わるたびにもう一度確認する
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      checkAccess(!!session);
    });

    // 画面を離れるときに監視をやめる
    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
    // ページ（pathname）が変わるたびに確認し直す
  }, [pathname, isPublicPage, isCompletePage, router]);

  // ログイン画面は確認を待たずにすぐ表示する
  if (isPublicPage) {
    return <>{children}</>;
  }

  // 確認が終わるまでは「読み込み中」を出しておく
  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">
        読み込み中...
      </div>
    );
  }

  return <>{children}</>;
}
