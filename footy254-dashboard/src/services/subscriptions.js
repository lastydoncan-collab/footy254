import {
    get,
    post,
} from "./api";

export async function getSubscriptionPlans() {

    const response = await get("/subscriptions/plans");

    return response.plans || [];

}

export async function getMySubscription() {

    return get("/subscriptions/me");

}

// 65s: a bit longer than the backend's own MPESA_REQUEST_TIMEOUT_SECONDS
// (60s by default) so a slow-but-real Daraja response has time to come back
// as an actual error message, instead of the frontend giving up first with
// a generic "server took too long" that hides it.
export async function startMpesaPayment(data) {

    return post(

        "/subscriptions/checkout",

        data,

        { timeoutMs: 65000 },

    );

}

export async function getCheckoutStatus(checkoutRequestId) {
    return get(
        `/subscriptions/checkout-status/${checkoutRequestId}`
    );
}

export async function getSubscriptionStatus(reference) {

    return get(

        `/subscriptions/status/${reference}`

    );

}

export async function cancelSubscription() {

    return post(

        "/subscriptions/cancel"

    );

}
