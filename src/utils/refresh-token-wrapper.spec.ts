/*!
 * © World Data Exchange. All rights reserved.
 */

import { refreshTokenWrapper } from "./refresh-token-wrapper";
import { refreshToken } from "../refresh-token";
import { shouldThrowError } from "../net";
import { SDKConfiguration } from "../types/sdk-configuration";
import { UserAccessToken } from "../types/user-access-token";
import { ContractDetails } from "../types/common";

jest.mock("../refresh-token", () => ({ refreshToken: jest.fn() }));
jest.mock("../net", () => ({ shouldThrowError: jest.fn() }));

const mockedRefreshToken = jest.mocked(refreshToken);
const mockedShouldThrowError = jest.mocked(shouldThrowError);

const token = (value: string): UserAccessToken => ({
    accessToken: { value: `${value}-access`, expiry: 1 },
    refreshToken: { value: `${value}-refresh`, expiry: 1 },
});

const OLD_TOKEN = token("old");
const NEW_TOKEN = token("new");
const CONTRACT_DETAILS: ContractDetails = { contractId: "test-contract-id", privateKey: "test-private-key" };
const SDK_CONFIG = {} as SDKConfiguration;
const EXPIRED_TOKEN_ERROR = new Error("expired token");

describe("refreshTokenWrapper", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        mockedRefreshToken.mockResolvedValue(NEW_TOKEN);
    });

    it("does not refresh or call onAccessTokenChange when the call succeeds", async () => {
        const onAccessTokenChange = jest.fn();
        const operation = jest.fn().mockResolvedValue("result");

        const result = await refreshTokenWrapper(
            operation,
            { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN, onAccessTokenChange },
            SDK_CONFIG
        );

        expect(result).toBe("result");
        expect(mockedRefreshToken).not.toHaveBeenCalled();
        expect(onAccessTokenChange).not.toHaveBeenCalled();
    });

    it("calls onAccessTokenChange with the new and previous token before retrying with the new token", async () => {
        const events: string[] = [];
        const onAccessTokenChange = jest.fn(async () => {
            await Promise.resolve();
            events.push("token-change");
        });
        const operation = jest
            .fn()
            .mockImplementationOnce(() => {
                events.push("call");
                throw EXPIRED_TOKEN_ERROR;
            })
            .mockImplementationOnce(() => {
                events.push("retry");
                return "result";
            });

        const result = await refreshTokenWrapper(
            operation,
            { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN, onAccessTokenChange },
            SDK_CONFIG
        );

        expect(result).toBe("result");
        expect(onAccessTokenChange).toHaveBeenCalledTimes(1);
        expect(onAccessTokenChange).toHaveBeenCalledWith(NEW_TOKEN, OLD_TOKEN);
        expect(events).toEqual(["call", "token-change", "retry"]);
        expect(operation).toHaveBeenLastCalledWith(expect.objectContaining({ userAccessToken: NEW_TOKEN }), SDK_CONFIG);
    });

    it("calls onAccessTokenChange even when the retried call fails, so the new token is not lost", async () => {
        const onAccessTokenChange = jest.fn();
        const retryError = new Error("retry failed");
        const operation = jest.fn().mockRejectedValueOnce(EXPIRED_TOKEN_ERROR).mockRejectedValueOnce(retryError);

        await expect(
            refreshTokenWrapper(
                operation,
                { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN, onAccessTokenChange },
                SDK_CONFIG
            )
        ).rejects.toBe(retryError);

        expect(onAccessTokenChange).toHaveBeenCalledWith(NEW_TOKEN, OLD_TOKEN);
    });

    it("does not retry when onAccessTokenChange throws, and throws its error", async () => {
        const handlerError = new Error("could not store token");
        const onAccessTokenChange = jest.fn().mockRejectedValue(handlerError);
        const operation = jest.fn().mockRejectedValueOnce(EXPIRED_TOKEN_ERROR);

        await expect(
            refreshTokenWrapper(
                operation,
                { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN, onAccessTokenChange },
                SDK_CONFIG
            )
        ).rejects.toBe(handlerError);

        expect(operation).toHaveBeenCalledTimes(1);
    });

    it("refreshes and retries as before when no onAccessTokenChange is given", async () => {
        const operation = jest.fn().mockRejectedValueOnce(EXPIRED_TOKEN_ERROR).mockResolvedValueOnce("result");

        const result = await refreshTokenWrapper(
            operation,
            { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN },
            SDK_CONFIG
        );

        expect(result).toBe("result");
        expect(operation).toHaveBeenCalledTimes(2);
    });

    it("does not refresh or call onAccessTokenChange when the error is not an expired token", async () => {
        const otherError = new Error("server error");
        mockedShouldThrowError.mockImplementation((error) => {
            throw error;
        });
        const onAccessTokenChange = jest.fn();
        const operation = jest.fn().mockRejectedValueOnce(otherError);

        await expect(
            refreshTokenWrapper(
                operation,
                { contractDetails: CONTRACT_DETAILS, userAccessToken: OLD_TOKEN, onAccessTokenChange },
                SDK_CONFIG
            )
        ).rejects.toBe(otherError);

        expect(mockedRefreshToken).not.toHaveBeenCalled();
        expect(onAccessTokenChange).not.toHaveBeenCalled();
    });
});
