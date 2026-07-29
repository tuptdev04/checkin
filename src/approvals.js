import { randomBytes } from "node:crypto";

export class ApprovalStore {
  constructor({ ttlMs, now = () => Date.now() }) {
    this.ttlMs = ttlMs;
    this.now = now;
    this.pending = new Map();
  }

  create(action) {
    this.prune();
    const id = randomBytes(9).toString("base64url");
    this.pending.set(id, {
      action,
      expiresAt: this.now() + this.ttlMs
    });
    return id;
  }

  consume(id) {
    const approval = this.pending.get(id);
    this.pending.delete(id);

    if (!approval || approval.expiresAt < this.now()) {
      return undefined;
    }
    return approval;
  }

  cancel(id) {
    return this.pending.delete(id);
  }

  prune() {
    const now = this.now();
    for (const [id, approval] of this.pending) {
      if (approval.expiresAt < now) this.pending.delete(id);
    }
  }
}
