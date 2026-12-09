/*!
 * © World Data Exchange. All rights reserved.
 */

import { shouldThrowError } from "../net";
import { refreshToken, RefreshTokenOptions } from "../refresh-token";
import { SDKConfiguration } from "../types/sdk-configuration";
import { UserAccessToken } from "../types/user-access-token";
import { AccessTokenChangeOptions } from "../types/access-token-change";
import { isFunction } from "./basic-utils";

export const refreshTokenWrapper = async <Args extends RefreshTokenOptions & AccessTokenChangeOptions, Return>(
    operation: (operationParameters: Args, sdkConfiguration: SDKConfiguration) => Return,
    prop: Args,
    sdkConfiguration: SDKConfiguration
): Promise<Return> => {
    try {
        return await operation(prop, sdkConfiguration);
    } catch (error) {
        shouldThrowError(error);
    }

    const newTokens: UserAccessToken = await refreshToken(
        {
            contractDetails: prop.contractDetails,
            userAccessToken: prop.userAccessToken,
        },
        sdkConfiguration
    );

    // Hand out the new token before it is used, so it is not lost when the retried call fails.
    if (isFunction(prop.onAccessTokenChange)) {
        await prop.onAccessTokenChange(newTokens, prop.userAccessToken);
    }

    return await operation(
        {
            ...prop,
            userAccessToken: newTokens,
        },
        sdkConfiguration
    );
};
