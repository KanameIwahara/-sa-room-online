"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { type Role, fetchUserRole } from "@/lib/auth";

// オンライン中のユーザー一覧から、SA の人数を数える
// （presenceState は「ユーザーごとの接続情報の配列」をまとめたオブジェクト）
function countOnlineSas(
  presenceState: Record<string, Array<{ role?: string }>>,
) {
  return Object.values(presenceState).filter((presences) =>
    presences.some((presence) => presence.role === "sa"),
  ).length;
}

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();

  // ----- ヘッダーに表示する情報 -----
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<Role | null>(null);
  const [onlineSaCount, setOnlineSaCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // ログイン中のユーザー情報を画面の状態に反映する（null ならログアウト状態にする）
  const showUser = async (user: User | null) => {
    if (!user) {
      setUserId(null);
      setUserEmail(null);
      setUserRole(null);
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email ?? null);
    setUserRole(await fetchUserRole(user.id));
  };

  // 1. ログイン中のユーザーと役割（生徒 / SA）を取得する
  useEffect(() => {
    // 最初に一度だけ、今のユーザーを取得する
    const loadCurrentUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      await showUser(user);
      setLoading(false);
    };
    loadCurrentUser();

    // ログイン・ログアウトしたら表示を更新する
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        showUser(session?.user ?? null);
      },
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [pathname]);

  // 2. オンライン中の SA の人数をリアルタイムで数える
  //    自分が SA なら、自分も「オンライン中」として登録する
  useEffect(() => {
    const channel = supabase.channel("online-sas", {
      config: {
        presence: {
          // 接続ごとの名前。未ログインなら適当な名前にする
          key: userId ?? `guest-${Math.random()}`,
        },
      },
    });

    channel
      // 誰かが入ったり出たりするたびに人数を数え直す
      .on("presence", { event: "sync" }, () => {
        setOnlineSaCount(
          countOnlineSas(
            channel.presenceState() as Record<string, Array<{ role?: string }>>,
          ),
        );
      })
      // 接続できたら、自分が SA のときだけ「オンライン中」と知らせる
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED" && userRole === "sa" && userId) {
          await channel.track({
            role: "sa",
            online_at: new Date().toISOString(),
          });
        }
      });

    // ユーザーが変わったり画面を離れたりしたら接続を切る
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, userRole]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    await showUser(null);
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* 左側：アプリロゴとオンラインSA人数表示 */}
        <div className="flex items-center space-x-4">
          <Link href="/questions" className="flex items-center space-x-2">
            <span className="text-xl font-bold text-indigo-600">
              QA Station
            </span>
          </Link>

          {/* オンライン中のSA人数バッジ */}
          <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-gray-100 border border-gray-200 text-xs font-medium text-gray-700">
            <span
              className={`w-2 h-2 rounded-full ${
                onlineSaCount > 0
                  ? "bg-emerald-500 animate-pulse"
                  : "bg-gray-400"
              }`}
            />
            <span>
              オンライン中のSA:{" "}
              <strong className="text-gray-900">{onlineSaCount}人</strong>
            </span>
          </div>
        </div>

        {/* 右側：ログイン状態とログアウト/ログインボタン */}
        <div className="flex items-center space-x-4">
          {!loading && (
            <>
              {userEmail ? (
                <div className="flex items-center space-x-3">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      userRole === "sa"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {userRole === "sa" ? "🧑‍🏫 SA（先輩）" : "👨‍🎓 生徒"}
                  </span>

                  <span className="hidden sm:inline text-xs text-gray-500">
                    {userEmail}
                  </span>

                  <button
                    onClick={handleLogout}
                    className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-red-600 border border-gray-300 hover:border-red-300 rounded-lg transition"
                  >
                    ログアウト
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition"
                >
                  ログイン / 新規登録
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
