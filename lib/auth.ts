// ログイン・登録まわりで Supabase とやりとりする処理をまとめたファイル
// 画面（app/login/page.tsx など）からは、ここの関数を呼ぶだけで済むようにしている

import { supabase } from "@/lib/supabase";

// アカウントの役割：生徒（student）か SA（sa）
export type Role = "student" | "sa";

// メールアドレスの前後の空白を取り、小文字にそろえる
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// 【仮登録】メールアドレス宛てに、本登録画面へのリンク付きの確認メールを送る
export async function sendPreregisterEmail(email: string) {
  // ユーザーは仮登録の時点ではパスワードを決めないので、
  // 誰にも分からないランダムな仮パスワードで登録しておく（本登録で上書きする）
  const temporaryPassword = crypto.randomUUID() + "Aa1!";

  // メールのリンクを押したときに開くページ（本登録画面）
  const completePageUrl =
    `${window.location.origin}/login?mode=complete` +
    `&email=${encodeURIComponent(email)}`;

  const { error } = await supabase.auth.signUp({
    email,
    password: temporaryPassword,
    options: { emailRedirectTo: completePageUrl },
  });

  if (error) throw error;
}

// 【本登録】パスワードと役割を保存する
// メールのリンクを開いた時点でログイン状態になっているので、そのユーザーの情報を更新する
export async function completeRegistration(password: string, role: Role) {
  // 1. メールのリンク経由でログイン状態になっているか確認する
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error(
      "認証セッションが確認できませんでした。メール内のリンクをもう一度クリックして開いてください。",
    );
  }

  // 2. 仮パスワードを本当のパスワードに上書きし、役割もユーザー情報に保存する
  const { data, error: updateError } = await supabase.auth.updateUser({
    password,
    data: { role },
  });

  if (updateError) throw updateError;

  // 3. 役割を profiles テーブルにも保存する（ヘッダーの表示などはこちらを読む）
  if (data.user) {
    const { error: profileError } = await supabase
      .from("profiles")
      .upsert({ id: data.user.id, role });

    if (profileError) {
      console.error("profiles の保存エラー:", profileError);
      throw new Error(
        `役割の保存に失敗しました（${profileError.message}）。もう一度「本登録を完了する」を押してください。`,
      );
    }
  }

  // 4. 自動ではログインさせず、いったんログアウトする
  await supabase.auth.signOut();
}

// 【ログイン】メールアドレスとパスワードでログインする
export async function loginWithPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) throw error;
}

// 【役割の取得】profiles テーブルからユーザーの役割を読む
// 見つからないときは生徒（student）として扱う
export async function fetchUserRole(userId: string): Promise<Role> {
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  return data?.role ?? "student";
}

// Supabase のエラー（英語）を、画面に出す日本語のメッセージに変える
export function toFriendlyErrorMessage(err: unknown) {
  const message = err instanceof Error ? err.message : "処理に失敗しました";

  if (message.toLowerCase().includes("invalid login credentials")) {
    return "メールアドレスまたはパスワードが正しくありません。";
  }

  return message;
}
