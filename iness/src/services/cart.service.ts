import { ApiResponseInterface } from "../interfaces/otherInterfaces";
import { config } from "../shared/config";
import { fetchWrapper } from "../helpers/fetchWrapper";
import { ChatMessage } from "../interfaces/chatInterface";
import { AddCartItemsApiCallInterface } from "../interfaces/cartInterface";
import { asyncStorageUtils } from "@/utils/asyncStorageUtils";
import { apiCache } from "@/utils/apiCache";
const baseUrl = `${config.apiUrl}/api`;
///// Exporting cartService functions --------------------------------------/
export const cartService = {
  getCartItems,
  addCartItems,
  deleteCartItems,
  updateCartItems,
  createRazorpayOrder,
  verifyRazorpayPayment,
  getOrderStatus,
  applyDiscountCoupon,
};

//// Funciton for fetching cart items ----/
async function getCartItems(countOnly?: boolean): Promise<ApiResponseInterface> {
  try {
    const loggedUser =
      await asyncStorageUtils.checkIfKeyExistsInAsyncStorage("user");
    if (!loggedUser.exists) {
      throw new Error("Some error has happened,try again");
    }
    let userId = loggedUser.data._id;
    let isDeleted = false;
    let url = `${baseUrl}/get-cart?userId=${userId}&isDeleted=${isDeleted}`;
    if (countOnly) {
      url += "&countOnly=true";
    }
    let response = await fetchWrapper.get(url);

    return response;
  } catch (error: any) {
    throw new Error("Error fetching cart items: " + error.message);
  }
}

//// Funciton for deleting the cart items
async function deleteCartItems(
  cartItemId: string
): Promise<ApiResponseInterface> {
  try {
    const response = await fetchWrapper.delete(`${baseUrl}/delete-cart/${cartItemId}`);
    if (response?.success) {
      await apiCache.clear("cart");
    }
    return response;
  } catch (error: any) {
    throw new Error("Error updating user: " + error.message);
  }
}

async function addCartItems(data: any): Promise<ApiResponseInterface> {
  try {
    const response = await fetchWrapper.post(`${baseUrl}/add-cart`, { ...data });
    if (response?.success) {
      await apiCache.clear("cart");
    }
    return response;
  } catch (error: any) {
    throw new Error("Error updating user: " + error.message);
  }
}

async function updateCartItems(data: any): Promise<ApiResponseInterface> {
  try {
    let action = data.action;
    const response = await fetchWrapper.put(`${baseUrl}/update-cart/${data.cartItemId}`, {
      action,
    });
    if (response?.success) {
      await apiCache.clear("cart");
    }
    return response;
  } catch (error: any) {
    throw new Error("Error updating user: " + error.message);
  }
}

async function createRazorpayOrder(data: any) {
  return fetchWrapper.post(
    `${baseUrl}/checkout-cart-razorpay`,
    { ...data },
    { timeoutMs: 30000 }
  );
}

async function verifyRazorpayPayment(data: {
  orderId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  return fetchWrapper.post(
    `${baseUrl}/verify-razorpay-payment`,
    data,
    { timeoutMs: 30000 }
  );
}

//// funciton for getting the order status -----------------------------------/
async function getOrderStatus(orderId: any) {
  try {
    return fetchWrapper.get(
      `${baseUrl}/get-order-status/${orderId}`,
      { timeoutMs: 20000 }
    );
  } catch (error: any) {
    throw new Error("Error updating user: " + error.message);
  }
}

///// Function for applying the discount coupon --------------------------------.
async function applyDiscountCoupon(couponCode: string) {
  return fetchWrapper.post(
    `${baseUrl}/apply-discount-coupon/${couponCode}`,
    {}
  );
}
