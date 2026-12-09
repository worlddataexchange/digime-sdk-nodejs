/*!
 * © World Data Exchange. All rights reserved.
 */

import { UserAccessToken } from "./user-access-token";

/**
 * Called when the SDK refreshed the user access token during a call (the access token expired).
 * It is called right after the refresh and before the call is retried with the new token, so the new token can be
 * stored even when the retried call fails. The handler is awaited: when it throws, the call fails with that error
 * and the new token is not used.
 *
 * @param newToken The refreshed user access token. Use this token for all following calls.
 * @param previousToken The user access token the call was made with (the one that was refreshed).
 */
export type AccessTokenChangeHandler = (
    newToken: UserAccessToken,
    previousToken: UserAccessToken
) => void | Promise<void>;

export interface AccessTokenChangeOptions {
    /**
     * Optional handler called when the SDK refreshes the user access token during this call.
     * See {@link AccessTokenChangeHandler}.
     */
    onAccessTokenChange?: AccessTokenChangeHandler;
}
