/*!
 * © World Data Exchange. All rights reserved.
 */

import { refreshTokenWrapper } from "./utils/refresh-token-wrapper";
import { readAccounts } from "./read-accounts";
import { readSession } from "./read-session";
import { readFileList } from "./read-file-list";
import { readFile } from "./read-file";
import { readFileMetadata } from "./read-file-metadata";
import { getUserStorage } from "./storage";
import { getOnboardServiceUrl } from "./get-onboard-service-url";
import { getReauthorizeAccountUrl } from "./get-reauthorize-account-url";
import { SDKConfiguration } from "./types/sdk-configuration";
import { UserAccessToken } from "./types/user-access-token";

/* eslint-disable @typescript-eslint/no-explicit-any */

jest.mock("./utils/refresh-token-wrapper", () => ({ refreshTokenWrapper: jest.fn() }));

const mockedRefreshTokenWrapper = jest.mocked(refreshTokenWrapper);

const USER_ACCESS_TOKEN: UserAccessToken = {
    accessToken: { value: "access", expiry: 1 },
    refreshToken: { value: "refresh", expiry: 1 },
};
const SDK_CONFIG = {} as SDKConfiguration;
const BASE_OPTIONS = {
    sessionKey: "session-key",
    fileName: "file-name",
    contractId: "contract-id",
    privateKey: "private-key",
    contractDetails: { contractId: "contract-id", privateKey: "private-key" },
    userAccessToken: USER_ACCESS_TOKEN,
};

// Every SDK call that can refresh the user access token passes onAccessTokenChange on to refreshTokenWrapper.
describe.each<[string, (options: any, sdkConfig: SDKConfiguration) => Promise<unknown>]>([
    ["readAccounts", readAccounts],
    ["readSession", readSession],
    ["readFileList", readFileList],
    ["readFile", readFile],
    ["readFileMetadata", readFileMetadata],
    ["getUserStorage", getUserStorage],
    ["getOnboardServiceUrl", getOnboardServiceUrl],
    ["getReauthorizeAccountUrl", getReauthorizeAccountUrl],
])("%s", (_name, call) => {
    beforeEach(() => {
        mockedRefreshTokenWrapper.mockReset();
        mockedRefreshTokenWrapper.mockResolvedValue({});
    });

    it("passes onAccessTokenChange on to refreshTokenWrapper", async () => {
        const onAccessTokenChange = jest.fn();

        await call({ ...BASE_OPTIONS, onAccessTokenChange }, SDK_CONFIG);

        expect(mockedRefreshTokenWrapper).toHaveBeenCalledTimes(1);
        expect(mockedRefreshTokenWrapper.mock.calls[0]?.[1]).toEqual(
            expect.objectContaining({ onAccessTokenChange, userAccessToken: USER_ACCESS_TOKEN })
        );
    });
});
