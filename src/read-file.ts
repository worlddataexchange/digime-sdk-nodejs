/*!
 * © World Data Exchange. All rights reserved.
 */

import { TypeValidationError } from "./errors";
import { isNonEmptyString } from "./utils/basic-utils";
import { net } from "./net";
import { decryptData, getRandomAlphaNumeric } from "./crypto";
import { assertIsDecodedCAFileHeaderResponse, MappedFileMetadata, RawFileMetadata } from "./types/api/ca-file-response";
import * as zlib from "node:zlib";
import { SDKConfiguration } from "./types/sdk-configuration";
import { UserAccessToken } from "./types/user-access-token";
import { AccessTokenChangeOptions } from "./types/access-token-change";
import { sign } from "jsonwebtoken";
import { refreshTokenWrapper } from "./utils/refresh-token-wrapper";
import { ContractDetails } from "./types/common";

export interface ReadFileOptions extends AccessTokenChangeOptions {
    sessionKey: string;
    privateKey: string;
    fileName: string;
    contractId: string;
    userAccessToken: UserAccessToken;
}

interface ReadFileOptionsFormated extends AccessTokenChangeOptions {
    sessionKey: string;
    fileName: string;
    userAccessToken: UserAccessToken;
    contractDetails: ContractDetails;
}

export type ReadFileMeta = MappedFileMetadata | RawFileMetadata;

export interface ReadFileResponse {
    fileData: Buffer;
    fileName: string;
    fileMetadata: ReadFileMeta;
    lastModified: string;
    userAccessToken?: UserAccessToken;
}

const _readFile = async (options: ReadFileOptionsFormated, sdkConfig: SDKConfiguration): Promise<ReadFileResponse> => {
    const { sessionKey, fileName, userAccessToken } = options;
    const { privateKey } = options.contractDetails;

    if (!isNonEmptyString(sessionKey)) {
        throw new TypeValidationError("Parameter sessionKey should be a non empty string");
    }

    const { compression, fileContent, fileMetadata, lastModified } = await fetchFile(options, sdkConfig);
    let data: Buffer = decryptData(privateKey, fileContent);

    if (compression === "brotli") {
        data = zlib.brotliDecompressSync(data);
    } else if (compression === "gzip") {
        data = zlib.gunzipSync(data);
    }

    return {
        fileData: data,
        fileMetadata,
        fileName,
        lastModified,
        userAccessToken,
    };
};

interface FetchFileResponse {
    fileContent: Buffer;
    fileMetadata: MappedFileMetadata | RawFileMetadata;
    lastModified: string;
    compression?: string;
}

const fetchFile = async (options: ReadFileOptionsFormated, sdkConfig: SDKConfiguration): Promise<FetchFileResponse> => {
    const { sessionKey, fileName, userAccessToken } = options;
    const { privateKey, contractId } = options.contractDetails;

    const response = await net.get(`${String(sdkConfig.baseUrl)}permission-access/query/${sessionKey}/${fileName}`, {
        headers: {
            accept: "application/octet-stream",
        },
        responseType: "buffer",
        retry: sdkConfig.retryOptions,
        hooks: {
            beforeRequest: [
                (options) => {
                    const jwt: string = sign(
                        {
                            access_token: userAccessToken.accessToken.value,
                            client_id: `${sdkConfig.applicationId}_${contractId}`,
                            nonce: getRandomAlphaNumeric(32),
                            timestamp: Date.now(),
                        },
                        privateKey.toString(),
                        {
                            algorithm: "PS512",
                            noTimestamp: true,
                        }
                    );
                    options.headers["Authorization"] = `Bearer ${jwt}`;
                },
            ],
        },
    });

    const lastModified = response.headers["last-modified"] as string;
    const fileContent: Buffer = response.body;
    const base64Meta: string = response.headers["x-metadata"] as string;
    let decodedMeta;

    if (base64Meta) {
        decodedMeta = JSON.parse(Buffer.from(base64Meta, "base64url").toString());
    }

    assertIsDecodedCAFileHeaderResponse(decodedMeta);

    return {
        compression: decodedMeta.compression,
        fileContent,
        fileMetadata: decodedMeta.metadata,
        lastModified,
    };
};

const readFile = async (options: ReadFileOptions, sdkConfig: SDKConfiguration): Promise<ReadFileResponse> => {
    const formatedOptions: ReadFileOptionsFormated = {
        sessionKey: options.sessionKey,
        fileName: options.fileName,
        userAccessToken: options.userAccessToken,
        onAccessTokenChange: options.onAccessTokenChange,
        contractDetails: {
            contractId: options.contractId,
            privateKey: options.privateKey,
        },
    };
    return refreshTokenWrapper(_readFile, formatedOptions, sdkConfig);
};

export { readFile };
