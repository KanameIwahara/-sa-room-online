"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

// 例：本登録画面のパスが /complete の場合
const PUBLIC_PATHS = ["/login", "/complete"];

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const isPublicPath = PUBLIC_PATHS.includes(pathname);

    const handleSession = (hasSession: boolean) => {
      if (!isMounted) return;

      if (!hasSession && !isPublicPath) {
        setAuthorized(false);
        router.replace("/login");
      } else if (hasSession && isPublicPath) {
        setAuthorized(false);
        router.replace("/questions");
      } else {
        setAuthorized(true);
      }
    };

    // 初回セッション確認（エラー時も固まらないよう catch を追加）
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        handleSession(!!session);
      })
      .catch((err) => {
        console.error("認証チェックエラー:", err);
        handleSession(false);
      });

    // 認証状態の変化（INITIAL_SESSION / ログイン / ログアウト）を監視
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(!!session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [pathname, router]);

  // ログイン画面は認証チェック完了を待たずに即座に表示する
  if (PUBLIC_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">
        読み込み中...
      </div>
    );
  }

  return <>{children}</>;
}
