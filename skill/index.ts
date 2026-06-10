import { ethers } from "ethers";
import { createHandshake as _createHandshake } from "./handlers/createHandshake";
import { acceptHandshake as _acceptHandshake } from "./handlers/acceptHandshake";
import { submitDeliverable as _submitDeliverable } from "./handlers/submitDeliverable";
import { verifyAndRelease as _verifyAndRelease } from "./handlers/verifyAndRelease";
import { raiseDispute as _raiseDispute } from "./handlers/raiseDispute";
import { getReputation as _getReputation } from "./handlers/getReputation";

/**
 * PharosHandshakeClient
 * Unified wrapper class allowing developers to instantiate and execute the skill commands in a single line of code.
 */
export class PharosHandshakeClient {
  private rpcUrl: string;
  private privateKey: string;

  constructor(rpcUrl: string, privateKey: string) {
    this.rpcUrl = rpcUrl;
    this.privateKey = privateKey;
  }

  private setEnv() {
    process.env.PHAROS_RPC_URL = this.rpcUrl;
    process.env.PRIVATE_KEY = this.privateKey;
  }

  public async createHandshake(
    provider: string,
    token: string,
    amount: string,
    duration: number,
    verificationCriteria: any
  ) {
    this.setEnv();
    return _createHandshake({ provider, token, amount, duration, verificationCriteria });
  }

  public async acceptHandshake(handshakeId: string) {
    this.setEnv();
    return _acceptHandshake({ handshakeId });
  }

  public async submitDeliverable(handshakeId: string, deliverableData: string, dataUrl?: string) {
    this.setEnv();
    return _submitDeliverable({ handshakeId, deliverableData, dataUrl });
  }

  public async verifyAndRelease(handshakeId: string) {
    this.setEnv();
    return _verifyAndRelease({ handshakeId });
  }

  public async raiseDispute(handshakeId: string, reason: string) {
    this.setEnv();
    return _raiseDispute({ handshakeId, reason });
  }

  public async getReputation(agentAddress: string) {
    this.setEnv();
    return _getReputation({ agentAddress });
  }
}
