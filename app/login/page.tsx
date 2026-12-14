"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type Role,
  completeRegistration,
  loginWithPassword,
  normalizeEmail,
  sendPreregisterEmail,
  toFriendlyErrorMessage,
} from "@/lib/auth";

// このページは 3 つの画面（モード）を切り替えて使う
//   login       … ログイン画面
//   preregister … 仮登録画面（メールアドレスを入力して確認メールを送る）
//   complete    … 本登録画面（メールのリンクから開き、役割とパスワードを決める）
type AuthMode = "login" | "preregister" | "complete";

type Message = {
  text: string;
  type: "error" | "success";
};

// モードごとに画面に出す文言
const MODE_TEXTS: Record<
  AuthMode,
  { title: string; description: string; submitLabel: string }
> = {
  login: {
    title: "ログイン",
    description: "メールアドレスとパスワードを入力してログインしてください。",
    submitLabel: "ログインする",
  },
  preregister: {
    title: "仮登録",
    description:
      "メールアドレスを入力してください。本登録へ進むためのメールを送信します。",
    submitLabel: "確認メールを送信する",
  },
  complete: {
    title: "本登録",
    description:
      "役割・メールアドレス・パスワードを設定して本登録を完了してください。",
    submitLabel: "本登録を完了する",
  },
};

// 本登録画面を開いたときに最初から出しておく案内
const COMPLETE_GUIDE_MESSAGE: Message = {
  text: "役割（生徒／SA）・メールアドレス・パスワードを入力して本登録を完了してください。",
  type: "success",
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // メールのリンクから来たときは URL が /login?mode=complete&email=... になっている
  const cameFromEmailLink = searchParams.get("mode") === "complete";
  const emailFromUrl = searchParams.get("email") ?? "";

  // ----- 画面の状態 -----
  // 画面下のリンクでモードを切り替えたときだけ値が入る（null の間は URL から決める）
  const [selectedMode, setSelectedMode] = useState<AuthMode | null>(null);
  // ユーザーが入力したメールアドレス（null の間は URL のメールアドレスを使う）
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("student");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const mode: AuthMode =
    selectedMode ?? (cameFromEmailLink ? "complete" : "login");
  const email = typedEmail ?? emailFromUrl;
  const texts = MODE_TEXTS[mode];

  // メールのリンクから来たとき、Supabase がログイン処理を終えたあとで
  // URL に付いている長いトークンを消して見た目を整える
  useEffect(() => {
    if (!cameFromEmailLink) return;

    const timer = setTimeout(() => {
      const cleanUrl = emailFromUrl
        ? `/login?mode=complete&email=${encodeURIComponent(emailFromUrl)}`
        : "/login?mode=complete";
      window.history.replaceState(null, "", cleanUrl);
    }, 500);

    return () => clearTimeout(timer);
  }, [cameFromEmailLink, emailFromUrl]);

  // ----- 画面の切り替え -----
  const switchMode = (nextMode: AuthMode) => {
    setSelectedMode(nextMode);
    setPassword("");
    setMessage(null);

    // ログイン画面に戻るときは URL の ?mode=complete なども消しておく
    if (nextMode === "login") {
      window.history.replaceState(null, "", "/login");
    }
  };

  // ----- 送信ボタンを押したとき -----
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // フォーム送信でページが再読み込みされるのを止める
    setLoading(true);
    setMessage(null);

    try {
      if (mode === "preregister") {
        await sendPreregisterEmail(normalizeEmail(email));
        setMessage({
          text: "確認メールを送信しました。メール内のリンクを押して本登録画面へ進んでください。",
          type: "success",
        });
      } else if (mode === "complete") {
        await completeRegistration(password, role);
        switchMode("login");
        setMessage({
          text: "本登録が完了しました。登録したメールアドレスとパスワードでログインしてください。",
          type: "success",
        });
      } else {
        await loginWithPassword(normalizeEmail(email), password);
        router.push("/questions");
        router.refresh();
      }
    } catch (err) {
      console.error("認証エラー:", err);
      setMessage({ text: toFriendlyErrorMessage(err), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // 本登録画面では、まだ何もメッセージがなければ案内を出す
  const displayMessage =
    message ?? (mode === "complete" ? COMPLETE_GUIDE_MESSAGE : null);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl shadow-md border border-gray-100">
        <div>
          <h2 className="mt-2 text-center text-2xl font-extrabold text-gray-900">
            {texts.title}
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {texts.description}
          </p>
        </div>

        {displayMessage && <MessageBox message={displayMessage} />}

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-4 rounded-md shadow-sm">
            {/* 役割の選択は本登録画面だけ */}
            {mode === "complete" && (
              <RoleSelector role={role} onChange={setRole} />
            )}

            {/* メールアドレスは全画面で表示（本登録画面では URL から入れて編集不可） */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                メールアドレス
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setTypedEmail(e.target.value)}
                readOnly={mode === "complete" && Boolean(email)}
                placeholder="example@mail.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 read-only:bg-gray-100 read-only:text-gray-500"
              />
            </div>

            {/* パスワードは仮登録画面では使わない */}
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
              {loading ? "処理中..." : texts.submitLabel}
            </button>
          </div>
        </form>

        {/* ログイン画面 ⇔ 仮登録画面 の切り替えリンク */}
        <div className="text-center pt-4 border-t border-gray-100 space-y-2">
          <button
            type="button"
            onClick={() =>
              switchMode(mode === "login" ? "preregister" : "login")
            }
            className="text-xs text-indigo-600 hover:underline font-medium"
          >
            {mode === "login"
              ? "アカウントをお持ちでないですか？ 仮登録へ"
              : "すでにアカウントをお持ちですか？ ログインへ"}
          </button>
        </div>
      </div>
    </div>
  );
}

// 成功（緑）またはエラー（赤）のメッセージ枠
function MessageBox({ message }: { message: Message }) {
  const colorClass =
    message.type === "error"
      ? "bg-red-50 text-red-600 border border-red-200"
      : "bg-green-50 text-green-600 border border-green-200";

  return <div className={`p-3 rounded-lg text-sm ${colorClass}`}>{message.text}</div>;
}

// 役割（生徒 / SA）を選ぶ 2 つのボタン
const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "student", label: "生徒" },
  { value: "sa", label: "SA（質問対応）" },
];

function RoleSelector({
  role,
  onChange,
}: {
  role: Role;
  onChange: (role: Role) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        アカウントの種類（役割）
      </label>
      <div className="grid grid-cols-2 gap-3">
        {ROLE_OPTIONS.map((option) => {
          const isSelected = role === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={`py-2.5 px-4 rounded-lg border text-sm font-medium transition ${
                isSelected
                  ? "bg-indigo-50 border-indigo-600 text-indigo-700 ring-1 ring-indigo-600"
                  : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// useSearchParams を使う画面は Suspense で包む必要がある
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
