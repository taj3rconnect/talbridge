// JobDiva native response types

export interface JDLoginResponse {
  token: string;
}

export interface JDCandidateDetail {
  id?: number;
  ID?: number;
  CANDIDATEID?: number;
  FIRSTNAME: string;
  LASTNAME: string;
  EMAIL?: string;
  PHONE1?: string;
  PHONE2?: string;
  PHONE3?: string;
  PHONE4?: string;
  PHONE1_TYPE?: string;
  PHONE2_TYPE?: string;
  PHONE3_TYPE?: string;
  PHONE4_TYPE?: string;
  ADDRESS1?: string;
  ADDRESS2?: string;
  CITY?: string;
  STATE?: string;
  ZIPCODE?: string;
  COUNTRY?: string;
  TITLE?: string;
  COMPANYNAME?: string;
  SKILLS?: string;
  SOURCE?: string;
  STATUS?: string;
  CONTACTID?: number;
}

export interface JDTalentSearchCandidate {
  CANDIDATEID: number;
  FIRSTNAME: string;
  LASTNAME: string;
  PHONE?: string;
  EMAIL?: string;
  CONTACTID?: number;
  TITLE?: string;
  CITY?: string;
  STATE?: string;
  COUNTRY?: string;
}

export interface JDJobDetail {
  JOBID?: number;
  id?: number;
  'job title'?: string;
  JOBTITLE?: string;
  jobTitle?: string;
  'job description'?: string;
  JOBDESCRIPTION?: string;
  'job status'?: string;
  JOBSTATUS?: string;
  'job type'?: string;
  POSITIONTYPE?: string;
  city?: string;
  CITY?: string;
  state?: string;
  STATE?: string;
  country?: string;
  COUNTRY?: string;
  zipcode?: string;
  ZIPCODE?: string;
  COMPANYNAME?: string;
  companyName?: string;
  PAYRATE?: number;
  PAYRATE_FROM?: number;
  PAYRATE_TO?: number;
  payRate?: number;
  SKILLS?: string;
  REQUIRED_STATE?: string;
  REQUIRED_COUNTRY?: string;
  REMOTE_PERCENTAGE?: string;
  AGENT_SEARCH_TITLE?: string;
  STARTDATE?: string;
  'reference #'?: string;
}

export interface JDCompanyDetail {
  ID?: number;
  COMPANYNAME: string;
  ADDRESS1?: string;
  ADDRESS2?: string;
  CITY?: string;
  STATE?: string;
  ZIPCODE?: string;
  COUNTRY?: string;
  PHONE?: string;
  EMAIL?: string;
  URL?: string;
  INDUSTRY?: string;
  COMPANY_TYPES?: string[];
  PARENTCOMPANYID?: number;
  PARENTCOMPANYNAME?: string;
}

export interface JDUserDetail {
  USERID?: number;
  FIRSTNAME: string;
  LASTNAME: string;
  EMAIL?: string;
  WORKPHONE?: string;
  MYSPACE?: string;
}

export interface JDSearchCompanyParams {
  address?: string;
  city?: string;
  company?: string;
  companyid?: number;
  country?: string;
  division?: string;
  maxReturned?: number;
  offset?: number;
  state?: string;
  types?: string[];
}

export interface JDTalentSearchParams {
  countries?: string[];
  resumeCount?: string;
  advancedSkills?: Array<{
    keyword: string;
    operation?: string;
    recent?: boolean;
    alternating?: boolean;
  }>;
  titles?: string[];
  states?: string[];
  withinMiles?: string;
  zipCode?: string;
}
