/**
 * API Client for making HTTP requests to the backend
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

export interface ApiError {
  message: string;
  status?: number;
  errors?: Record<string, string[]>;
}

class ApiClient {
  private baseURL: string;
  private defaultHeaders: HeadersInit;

  constructor() {
    this.baseURL = API_BASE_URL;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    };
  }

  private getAuthToken(): string | null {
    // Get token from localStorage or AuthProvider context
    return localStorage.getItem('hrim_auth_token');
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    skipAuth = false
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const token = this.getAuthToken();

    const headers: HeadersInit = {
      ...this.defaultHeaders,
      ...options.headers,
    };

    // Add auth token if available and not skipping auth (for public routes)
    if (token && !skipAuth) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
      
      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);

      // Handle non-JSON responses
      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('application/json')) {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return {} as T;
      }

      let data;
      try {
        data = await response.json();
      } catch (jsonError) {
        throw new Error(`Invalid JSON response from server (status: ${response.status})`);
      }

      if (!response.ok) {
        const error: ApiError = {
          message: data.message || `An error occurred (${response.status})`,
          status: response.status,
          errors: data.errors,
        };
        throw error;
      }

      return data;
    } catch (error) {
      // If it's already an ApiError, throw it as-is
      if (error && typeof error === 'object' && 'message' in error && 'status' in error) {
        throw error;
      }
      // If it's a standard Error, throw it with more context
      if (error instanceof Error) {
        // Handle abort/timeout
        if (error.name === 'AbortError') {
          throw new Error(`Request timeout: The server took too long to respond at ${url}`);
        }
        // Add URL context to network errors
        if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError') || error.name === 'TypeError') {
          throw new Error(`Network error: Cannot connect to server at ${url}. Please check if the backend is running and accessible.`);
        }
        throw error;
      }
      // Otherwise, create a network error with more context
      throw new Error(`Network error occurred: ${error || 'Unknown error'}`);
    }
  }

  async get<T>(endpoint: string, options?: RequestInit, skipAuth = false): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' }, skipAuth);
  }

  /**
   * Fetch a binary response.
   *
   * Separate from get() because these endpoints are authenticated: a plain
   * <a download> link carries no Authorization header, so the browser would be
   * refused. Fetching here and handing back a blob keeps the header on.
   */
  async getBlob(endpoint: string): Promise<Blob> {
    const token = this.getAuthToken();
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      // The error body is JSON even though the success body is not.
      const message = await response
        .json()
        .then((body) => body?.message)
        .catch(() => undefined);
      throw new Error(message || `Request failed with status ${response.status}`);
    }

    return response.blob();
  }

  async post<T>(endpoint: string, data?: unknown, options?: RequestInit, skipAuth = false): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    }, skipAuth);
  }

  async put<T>(endpoint: string, data?: unknown, options?: RequestInit, skipAuth = false): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    }, skipAuth);
  }

  async patch<T>(endpoint: string, data?: unknown, options?: RequestInit, skipAuth = false): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
    }, skipAuth);
  }

  async delete<T>(endpoint: string, options?: RequestInit, skipAuth = false): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' }, skipAuth);
  }

  async postFormData<T>(endpoint: string, formData: FormData, skipAuth = false): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const token = this.getAuthToken();

    const headers: HeadersInit = {};
    // Don't set Content-Type for FormData - browser will set it with boundary

    // Add auth token if available
    if (token && !skipAuth) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout for file uploads
      
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: formData,
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('application/json')) {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return {} as T;
      }

      const data = await response.json();

      if (!response.ok) {
        const error: ApiError = {
          message: data.message || `An error occurred (${response.status})`,
          status: response.status,
          errors: data.errors,
        };
        throw error;
      }

      return data;
    } catch (error) {
      if (error && typeof error === 'object' && 'message' in error && 'status' in error) {
        throw error;
      }
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error(`Request timeout: The server took too long to respond at ${url}`);
        }
        if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError') || error.name === 'TypeError') {
          throw new Error(`Network error: Cannot connect to server at ${url}. Please check if the backend is running and accessible.`);
        }
        throw error;
      }
      throw new Error(`Network error occurred: ${error || 'Unknown error'}`);
    }
  }
}

export const apiClient = new ApiClient();

