import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

/** Argon2id password hashing (PRD S1). */
@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return hash(password, { type: argon2id });
  }

  verify(passwordHash: string, password: string): Promise<boolean> {
    return verify(passwordHash, password);
  }
}
