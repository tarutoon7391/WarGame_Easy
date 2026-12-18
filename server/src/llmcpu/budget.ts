// 1部屋あたりの API 呼び出し回数の上限。使い切ったら、その部屋の LLM CPU はテンプレ動作に戻る
export class RoomCallBudget {
  private used = 0;
  private announced = false;

  constructor(readonly limit: number) {}

  /** 1回分使えるなら使って true。使い切っていたら false */
  take(): boolean {
    if (this.used >= this.limit) return false;
    this.used++;
    return true;
  }

  get exhausted(): boolean {
    return this.used >= this.limit;
  }

  get count(): number {
    return this.used;
  }

  /** 使い切ったことを初めて知らせるときだけ true（ログを1回だけ出すため） */
  shouldAnnounceExhausted(): boolean {
    if (!this.exhausted || this.announced) return false;
    this.announced = true;
    return true;
  }
}
