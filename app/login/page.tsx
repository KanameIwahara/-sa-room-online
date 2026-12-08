"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type AuthMode = "login" | "preregister" | "complete";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isCompleteParam = searchParams.get("mode") === "complete";
  const emailParam = searchParams.get("email") ?? "";

  // ユーザーが画面上のボタンで切り替えた場合のみ上書きする
  const [overrideMode, setOverrideMode] = useState<AuthMode | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"student" | "sa">("student");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    type: "error" | "success";
  } | null>(null);

  const mode: AuthMode =
    overrideMode ?? (isCompleteParam ? "complete" : "login");
  const email = emailInput ?? emailParam;

  // メールリンクから遷移した際、Supabaseがトークン処理を終えた後にURLの見た目を整理する
  useEffect(() => {
    if (!isCompleteParam) return;

    const timer = setTimeout(() => {
      const cleanUrl = emailParam
        ? `/login?mode=complete&email=${encodeURIComponent(emailParam)}`
        : "/login?mode=complete";
      window.history.replaceState(null, "", cleanUrl);
    }, 500);

    return () => clearTimeout(timer);
  }, [isCompleteParam, emailParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    const completePageUrl = `${window.location.origin}/login?mode=complete`;

    try {
      if (mode === "preregister") {
        // ③ 仮登録：本登録画面へ誘導するメールを送信
        const tempSecret = crypto.randomUUID() + "Aa1!";
        const redirectWithEmail = `${completePageUrl}&email=${encodeURIComponent(
          normalizedEmail,
        )}`;

        const { error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: tempSecret,
          options: {
            emailRedirectTo: redirectWithEmail,
          },
        });

        if (error) throw error;

        setMessage({
          text: "確認メールを送信しました。メール内のリンクを押して本登録画面へ進んでください。",
          type: "success",
        });
      } else if (mode === "complete") {
        // メールリンク経由の認証セッションがあるか確認
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          throw new Error(
            "認証セッションが確認できませんでした。メール内のリンクをもう一度クリックして開いてください。",
          );
        }

        // ④〜⑤ 本登録：仮パスワードを本パスワードに上書きし、役割（role）を保存する
        const { data: updatedData, error: updateError } =
          await supabase.auth.updateUser({
            password,
            data: {
              role,
            },
          });

        if (updateError) throw updateError;

        // profilesテーブルがある場合は役割も同期しておく
        if (updatedData.user) {
          const { error: profileError } = await supabase
            .from("profiles")
            .upsert({
              id: updatedData.user.id,
              role,
            });

          if (profileError) {
            throw new Error(
              `プロフィール情報の保存に失敗しました: ${profileError.message}`,
            );
          }
        }

        // 自動ログインさせず、サインアウトしてログイン画面へ切り替え
        await supabase.auth.signOut();
        setPassword("");
        setOverrideMode("login");
        window.history.replaceState(null, "", "/login");
        setMessage({
          text: "本登録が完了しました。登録したメールアドレスとパスワードでログインしてください。",
          type: "success",
        });
      } else {
        // ①・⑥ ログイン画面でメールアドレスとパスワードを入力してログイン
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) throw error;

        router.push("/questions");
        router.refresh();
      }
    } catch (err: unknown) {
      console.error("認証エラー:", err);
      const rawMessage =
        err instanceof Error ? err.message : "処理に失敗しました";
      const friendlyMessage = rawMessage
        .toLowerCase()
        .includes("invalid login credentials")
        ? "メールアドレスまたはパスワードが正しくありません。"
        : rawMessage;
      setMessage({
        text: friendlyMessage,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  // 本登録モードの初期案内メッセージ
  const displayMessage =
    message ??
    (mode === "complete"
      ? {
          text: "役割（生徒／SA）・メールアドレス・パスワードを入力して本登録を完了してください。",
          type: "success" as const,
        }
      : null);

  const titleText =
    mode === "preregister"
      ? "仮登録"
      : mode === "complete"
        ? "本登録"
        : "ログイン";

  const descriptionText =
    mode === "preregister"
      ? "メールアドレスを入力してください。本登録へ進むためのメールを送信します。"
      : mode === "complete"
        ? "役割・メールアドレス・パスワードを設定して本登録を完了してください。"
        : "メールアドレスとパスワードを入力してログインしてください。";

  const submitButtonText = loading
    ? "処理中..."
    : mode === "preregister"
      ? "確認メールを送信する"
      : mode === "complete"
        ? "本登録を完了する"
        : "ログインする";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl shadow-md border border-gray-100">
        <div>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-gray-900">
            {titleText}
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {descriptionText}
          </p>
        </div>

        {displayMessage && (
          <div
            className={`p-3 rounded-lg text-sm ${
              displayMessage.type === "error"
                ? "bg-red-50 text-red-600 border border-red-200"
                : "bg-green-50 text-green-600 border border-green-200"
            }`}
          >
            {displayMessage.text}
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-4 rounded-md shadow-sm">
            {/* ④ 本登録画面：役割（生徒 / SA）の選択 */}
            {mode === "complete" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  アカウントの種類（役割）
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole("student")}
                    className={`py-2.5 px-4 rounded-lg border text-sm font-medium transition ${
                      role === "student"
                        ? "bg-indigo-50 border-indigo-600 text-indigo-700 ring-1 ring-indigo-600"
                        : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    生徒
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("sa")}
                    className={`py-2.5 px-4 rounded-lg border text-sm font-medium transition ${
                      role === "sa"
                        ? "bg-indigo-50 border-indigo-600 text-indigo-700 ring-1 ring-indigo-600"
                        : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    SA（質問対応）
                  </button>
                </div>
              </div>
            )}

            {/* メールアドレス（①ログイン・②仮登録・④本登録で表示） */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                メールアドレス
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmailInput(e.target.value)}
                readOnly={mode === "complete" && Boolean(email)}
                placeholder="example@mail.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 read-only:bg-gray-100 read-only:text-gray-500"
              />
            </div>

            {/* パスワード（②仮登録では非表示、④本登録と①ログインで表示） */}
            {mode !== "preregister" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  パスワード
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6文字以上"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-sm transition duration-150 disabled:opacity-50"
            >
              {submitButtonText}
            </button>
          </div>
        </form>

        {/* ①ログインと②仮登録の切り替え */}
        <div className="text-center pt-4 border-t border-gray-100 space-y-2">
          {mode === "login" ? (
            <button
              type="button"
              onClick={() => {
                setOverrideMode("preregister");
                setPassword("");
                setMessage(null);
              }}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              アカウントをお持ちでないですか？ 仮登録へ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOverrideMode("login");
                setPassword("");
                setMessage(null);
                window.history.replaceState(null, "", "/login");
              }}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              すでにアカウントをお持ちですか？ ログインへ
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">
          読み込み中...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
