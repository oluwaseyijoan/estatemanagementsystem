export type Role = 'resident' | 'guard' | 'admin'
export type VisitStatus = 'active' | 'used' | 'expired'

export interface Profile {
  id: string
  full_name: string
  role: Role
  unit_number: string | null
  created_at: string
}

export interface VisitRequest {
  id: string
  resident_id: string
  visitor_name: string
  visitor_phone: string
  pin_code: string
  status: VisitStatus
  expires_at: string
  created_at: string
}

export interface VisitLog {
  id: string
  visit_request_id: string
  guard_id: string
  checked_in_at: string
  checked_out_at: string | null
}


export interface VisitRequestWithResident extends VisitRequest {
  profiles: Profile
}


export interface VisitLogWithRequest extends VisitLog {
  visit_requests: VisitRequestWithResident
}